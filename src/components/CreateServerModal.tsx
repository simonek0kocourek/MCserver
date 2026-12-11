"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileArchive,
  Filter,
  Loader2,
  Plus,
  Upload,
  X,
} from "lucide-react";
import type {
  LoaderVersionOption,
  McServer,
  MrpackPreview,
  ServerSoftware,
  SystemTelemetry,
} from "@/lib/types";

interface VersionOption {
  version: string;
  neoforgeVersion?: string;
}

const SOFTWARE_OPTIONS: {
  id: ServerSoftware;
  label: string;
  badge: string;
  desc: string;
}[] = [
  { id: "paper", label: "Paper", badge: "Plugins", desc: "High-performance Spigot/Bukkit fork" },
  { id: "fabric", label: "Fabric", badge: "Mods", desc: "Lightweight modern mod loader" },
  { id: "neoforge", label: "NeoForge", badge: "Mods", desc: "Next-gen Forge mod ecosystem" },
  { id: "vanilla", label: "Vanilla", badge: "Pure", desc: "Official Mojang server JAR" },
];

export default function CreateServerModal({
  open,
  onClose,
  onCreated,
  system,
  existingServers,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (server: McServer) => void;
  system: SystemTelemetry | null;
  existingServers: McServer[];
}) {
  const [mode, setMode] = useState<"custom" | "mrpack">("custom");
  const [name, setName] = useState("");
  const [software, setSoftware] = useState<ServerSoftware>("paper");
  const [versions, setVersions] = useState<VersionOption[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [mcVersion, setMcVersion] = useState("");

  const [loaders, setLoaders] = useState<LoaderVersionOption[]>([]);
  const [loadersLoading, setLoadersLoading] = useState(false);
  const [loaderVersion, setLoaderVersion] = useState("");

  const [ramMb, setRamMb] = useState(4096);
  const [port, setPort] = useState(25565);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // .mrpack state
  const [mrpackFile, setMrpackFile] = useState<File | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [preview, setPreview] = useState<MrpackPreview | null>(null);
  const [includeOptional, setIncludeOptional] = useState(true);
  const [showSkippedList, setShowSkippedList] = useState(false);

  const playDomain = process.env.NEXT_PUBLIC_PLAY_DOMAIN || "play.sim0nek.com";

  const maxSafeRamMb = useMemo(() => {
    const raw = system?.memory.maxAllocatableRamMb ?? 20480;
    return Math.max(2048, Math.floor(raw / 512) * 512);
  }, [system]);

  const usedPorts = useMemo(
    () => new Set(existingServers.map((s) => s.port)),
    [existingServers]
  );

  const availablePorts = useMemo(() => {
    const list: number[] = [];
    for (let p = 25565; p <= 25575; p++) {
      if (!usedPorts.has(p)) list.push(p);
    }
    return list;
  }, [usedPorts]);

  useEffect(() => {
    if (!open) return;
    if (availablePorts.length > 0 && !availablePorts.includes(port)) {
      setPort(availablePorts[0]);
    }
  }, [open, availablePorts, port]);

  // Load MC versions whenever software changes in Custom mode
  useEffect(() => {
    if (!open || mode !== "custom") return;
    let cancelled = false;
    setVersionsLoading(true);
    setError(null);

    fetch(`/api/panel/versions?software=${encodeURIComponent(software)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          versions?: VersionOption[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Failed to load versions");
        if (cancelled) return;
        const list = data.versions || [];
        setVersions(list);
        if (list.length > 0) {
          setMcVersion(list[0].version);
        } else {
          setMcVersion("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load versions");
          setVersions([]);
          setMcVersion("");
        }
      })
      .finally(() => {
        if (!cancelled) setVersionsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, mode, software]);

  // Load Loader/Build versions whenever software + mcVersion change in Custom mode
  useEffect(() => {
    if (!open || mode !== "custom" || !mcVersion) {
      setLoaders([]);
      setLoaderVersion("");
      return;
    }
    let cancelled = false;
    setLoadersLoading(true);

    fetch(
      `/api/panel/loaders?software=${encodeURIComponent(software)}&mcVersion=${encodeURIComponent(mcVersion)}`
    )
      .then(async (res) => {
        const data = (await res.json()) as {
          loaders?: LoaderVersionOption[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Failed to load loader versions");
        if (cancelled) return;
        const list = data.loaders || [];
        setLoaders(list);
        const preferred = list.find((l) => l.stable) || list[0];
        setLoaderVersion(preferred?.version || "");
      })
      .catch(() => {
        if (!cancelled) {
          setLoaders([]);
          setLoaderVersion("");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadersLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, mode, software, mcVersion]);

  if (!open) return null;

  const projectedActiveRam = (system?.memory.activeAllocatedRamMb ?? 0) + ramMb;
  const exceedsLiveCap =
    system !== null && projectedActiveRam > system.memory.maxAllocatableRamMb;

  async function handleSelectMrpack(file: File | null) {
    setMrpackFile(file);
    setPreview(null);
    setError(null);
    setShowSkippedList(false);
    if (!file) return;

    setInspecting(true);
    try {
      const tokRes = await fetch("/api/panel/upload-token", { cache: "no-store" });
      if (!tokRes.ok) throw new Error("Failed to get upload authorization token");
      const { apiUrl, token } = (await tokRes.json()) as {
        apiUrl: string;
        token: string;
      };

      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch(`${apiUrl}/api/mrpack/inspect`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = (await res.json()) as MrpackPreview & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to parse .mrpack file");
      }
      setPreview(data);
      if (!name.trim() && data.name) {
        setName(data.name.slice(0, 48));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to inspect .mrpack");
      setMrpackFile(null);
    } finally {
      setInspecting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "custom") {
        const res = await fetch("/api/panel/servers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            software,
            mcVersion,
            loaderVersion: loaderVersion || undefined,
            ramMb,
            port,
          }),
        });
        const data = (await res.json()) as { server?: McServer; error?: string };
        if (!res.ok || !data.server) {
          throw new Error(data.error || "Failed to create server");
        }
        resetAndClose(data.server);
        return;
      }

      // Import .mrpack mode
      if (!mrpackFile || !preview) {
        throw new Error("Please select a valid .mrpack modpack file");
      }
      const tokRes = await fetch("/api/panel/upload-token", { cache: "no-store" });
      if (!tokRes.ok) throw new Error("Failed to get upload authorization token");
      const { apiUrl, token } = (await tokRes.json()) as {
        apiUrl: string;
        token: string;
      };

      const fd = new FormData();
      fd.append("file", mrpackFile);
      fd.append("name", (name.trim() || preview.name).slice(0, 48));
      fd.append("software", preview.software);
      fd.append("mcVersion", preview.mcVersion);
      if (preview.loaderVersion) fd.append("loaderVersion", preview.loaderVersion);
      fd.append("ramMb", String(ramMb));
      fd.append("port", String(port));
      fd.append("includeOptional", includeOptional ? "true" : "false");

      const res = await fetch(`${apiUrl}/api/servers/import-mrpack`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = (await res.json()) as { server?: McServer; error?: string };
      if (!res.ok || !data.server) {
        throw new Error(data.error || "Failed to import .mrpack server");
      }
      resetAndClose(data.server);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create server");
    } finally {
      setSubmitting(false);
    }
  }

  function resetAndClose(created: McServer) {
    setName("");
    setMrpackFile(null);
    setPreview(null);
    onCreated(created);
    onClose();
  }

  const canSubmit =
    !submitting &&
    availablePorts.length > 0 &&
    (mode === "custom"
      ? Boolean(name.trim() && mcVersion && (software === "vanilla" || loaderVersion))
      : Boolean(mrpackFile && preview && (name.trim() || preview?.name)));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#232A38] bg-[#12161D] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#232A38] px-6 py-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-amber-400">
              Provision Instance
            </p>
            <h2 className="font-display text-lg font-semibold text-zinc-100">
              Create Minecraft Server
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-[#181D27] hover:text-zinc-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 border-b border-[#232A38] bg-[#0B0D11]/60 px-6 py-3">
          <button
            type="button"
            onClick={() => {
              setMode("custom");
              setError(null);
            }}
            className={`rounded-lg px-3 py-2 font-display text-xs font-semibold transition ${
              mode === "custom"
                ? "bg-amber-500 text-zinc-950"
                : "border border-[#232A38] bg-[#12161D] text-zinc-300 hover:border-zinc-600"
            }`}
          >
            Custom Server (MC + Loader)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("mrpack");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 font-display text-xs font-semibold transition ${
              mode === "mrpack"
                ? "bg-amber-500 text-zinc-950"
                : "border border-[#232A38] bg-[#12161D] text-zinc-300 hover:border-zinc-600"
            }`}
          >
            <FileArchive className="h-3.5 w-3.5" />
            Import .mrpack Modpack
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          {mode === "mrpack" && (
            <div className="space-y-3">
              <label className="block cursor-pointer rounded-xl border border-dashed border-[#334155] bg-[#0B0D11] p-5 text-center transition hover:border-amber-500/60">
                <input
                  type="file"
                  accept=".mrpack,application/x-modrinth-modpack+zip"
                  className="hidden"
                  onChange={(e) =>
                    void handleSelectMrpack(e.target.files?.[0] || null)
                  }
                />
                {inspecting ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
                    <span className="font-mono text-xs text-zinc-300">
                      Inspecting modrinth.index.json &amp; filtering client-only mods...
                    </span>
                  </div>
                ) : mrpackFile && preview ? (
                  <div className="flex items-center justify-between gap-3 text-left">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="font-display text-sm font-semibold text-zinc-100">
                          {preview.name}
                        </div>
                        <div className="font-mono text-[11px] text-zinc-400">
                          {mrpackFile.name} &middot; MC {preview.mcVersion} &middot;{" "}
                          {preview.software.toUpperCase()}{" "}
                          {preview.loaderVersion || ""}
                        </div>
                      </div>
                    </div>
                    <span className="rounded border border-[#232A38] bg-[#181D27] px-2.5 py-1 font-mono text-[11px] text-zinc-300">
                      Change file
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1.5 py-2">
                    <Upload className="h-6 w-6 text-amber-400" />
                    <span className="font-display text-sm font-medium text-zinc-200">
                      Choose a Modrinth <code className="text-amber-300">.mrpack</code> file
                    </span>
                    <span className="text-xs text-zinc-500">
                      Auto-detects MC + loader version and filters out client-only mods
                    </span>
                  </div>
                )}
              </label>

              {preview && (
                <div className="space-y-3 rounded-xl border border-[#232A38] bg-[#0B0D11] p-4">
                  <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                      <div className="text-base font-bold text-emerald-300">
                        {includeOptional
                          ? preview.serverFilesCount
                          : preview.serverFilesCount -
                            preview.optionalServerFilesCount}
                      </div>
                      <div className="text-[10px] uppercase text-emerald-400/90">
                        Server-side Mods
                      </div>
                    </div>
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
                      <div className="text-base font-bold text-amber-300">
                        {preview.skippedClientCount}
                      </div>
                      <div className="text-[10px] uppercase text-amber-400/90">
                        Client-only Skipped
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#232A38] bg-[#12161D] p-2.5">
                      <div className="text-base font-bold text-zinc-200">
                        {preview.overrideFilesCount}
                      </div>
                      <div className="text-[10px] uppercase text-zinc-400">
                        Config Overrides
                      </div>
                    </div>
                  </div>

                  {preview.warning && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <span>{preview.warning}</span>
                    </div>
                  )}

                  {preview.optionalServerFilesCount > 0 && (
                    <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#232A38] bg-[#12161D] px-3 py-2 text-xs text-zinc-300">
                      <span>
                        Include optional server-side mods (
                        {preview.optionalServerFilesCount})
                      </span>
                      <input
                        type="checkbox"
                        checked={includeOptional}
                        onChange={(e) => setIncludeOptional(e.target.checked)}
                        className="h-4 w-4 accent-amber-500"
                      />
                    </label>
                  )}

                  {preview.skippedClientCount > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowSkippedList((v) => !v)}
                        className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-400 hover:text-zinc-200"
                      >
                        <Filter className="h-3 w-3 text-amber-400" />
                        {showSkippedList ? "Hide" : "View"} {preview.skippedClientCount}{" "}
                        auto-filtered client-only entries
                        {showSkippedList ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : (
                          <ChevronDown className="h-3 w-3" />
                        )}
                      </button>
                      {showSkippedList && (
                        <div className="mt-2 max-h-32 space-y-1 overflow-y-auto rounded-lg border border-[#232A38] bg-[#12161D] p-2.5 font-mono text-[11px] text-zinc-400">
                          {preview.skippedClientFiles.map((f, idx) => (
                            <div
                              key={`${f.path}-${idx}`}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="truncate text-zinc-300">
                                {f.fileName}
                              </span>
                              <span className="shrink-0 text-[10px] text-amber-400/80">
                                {f.reason}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-zinc-400">
              Server Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                mode === "mrpack" && preview
                  ? preview.name
                  : "e.g. Survival SMP"
              }
              maxLength={48}
              required={mode === "custom"}
              className="w-full rounded-lg border border-[#232A38] bg-[#0B0D11] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/70 focus:outline-none"
            />
          </div>

          {mode === "custom" && (
            <>
              <div>
                <label className="mb-2 block font-mono text-xs uppercase tracking-wider text-zinc-400">
                  Server Software
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {SOFTWARE_OPTIONS.map((opt) => {
                    const active = software === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSoftware(opt.id)}
                        className={`rounded-lg border p-3 text-left transition ${
                          active
                            ? "border-amber-500 bg-amber-500/10"
                            : "border-[#232A38] bg-[#0B0D11] hover:border-zinc-600"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-semibold text-zinc-100">
                            {opt.label}
                          </span>
                          <span className="rounded bg-[#181D27] px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400">
                            {opt.badge}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-500">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-zinc-400">
                    Minecraft Version
                  </label>
                  <div className="relative">
                    <select
                      value={mcVersion}
                      onChange={(e) => setMcVersion(e.target.value)}
                      disabled={versionsLoading || versions.length === 0}
                      required
                      className="w-full rounded-lg border border-[#232A38] bg-[#0B0D11] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-amber-500/70 focus:outline-none disabled:opacity-50"
                    >
                      {versionsLoading ? (
                        <option value="">Fetching versions...</option>
                      ) : (
                        versions.slice(0, 80).map((v) => (
                          <option key={v.version} value={v.version}>
                            {v.version}
                          </option>
                        ))
                      )}
                    </select>
                    {versionsLoading && (
                      <Loader2 className="pointer-events-none absolute right-8 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-amber-400" />
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-zinc-400">
                    {software === "paper"
                      ? "Paper Build Version"
                      : software === "vanilla"
                        ? "Runtime"
                        : `${software.charAt(0).toUpperCase() + software.slice(1)} Loader Version`}
                  </label>
                  <div className="relative">
                    <select
                      value={loaderVersion}
                      onChange={(e) => setLoaderVersion(e.target.value)}
                      disabled={
                        loadersLoading ||
                        loaders.length === 0 ||
                        software === "vanilla"
                      }
                      className="w-full rounded-lg border border-[#232A38] bg-[#0B0D11] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-amber-500/70 focus:outline-none disabled:opacity-60"
                    >
                      {loadersLoading ? (
                        <option value="">Loading loader builds...</option>
                      ) : loaders.length === 0 ? (
                        <option value="">No loader builds available</option>
                      ) : (
                        loaders.slice(0, 60).map((l) => (
                          <option key={l.version} value={l.version}>
                            {l.label}
                          </option>
                        ))
                      )}
                    </select>
                    {loadersLoading && (
                      <Loader2 className="pointer-events-none absolute right-8 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-amber-400" />
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-zinc-400">
                Port ({playDomain}
                {port === 25565 ? "" : `:${port}`})
              </label>
              <select
                value={port}
                onChange={(e) => setPort(Number(e.target.value))}
                disabled={availablePorts.length === 0}
                className="w-full rounded-lg border border-[#232A38] bg-[#0B0D11] px-3.5 py-2.5 font-mono text-sm text-zinc-100 focus:border-amber-500/70 focus:outline-none"
              >
                {availablePorts.length === 0 ? (
                  <option value="">No free ports (25565-25575)</option>
                ) : (
                  availablePorts.map((p) => (
                    <option key={p} value={p}>
                      {p} {p === 25565 ? "(Default)" : ""}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <label className="font-mono text-xs uppercase tracking-wider text-zinc-400">
                  JVM Heap RAM
                </label>
                <span className="font-mono text-xs font-semibold tabular-nums text-amber-400">
                  {(ramMb / 1024).toFixed(1)} GB
                </span>
              </div>
              <input
                type="range"
                min={2048}
                max={maxSafeRamMb}
                step={512}
                value={Math.min(ramMb, maxSafeRamMb)}
                onChange={(e) => setRamMb(Number(e.target.value))}
                className="rack-slider mt-2 w-full"
              />
              <div className="mt-1.5 flex justify-between font-mono text-[10px] text-zinc-500">
                <span>2.0 GB</span>
                <span>Cap: {(maxSafeRamMb / 1024).toFixed(1)} GB</span>
              </div>
            </div>
          </div>

          {exceedsLiveCap && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Note: Starting this alongside currently active servers would reach{" "}
                {(projectedActiveRam / 1024).toFixed(1)} GB, exceeding the{" "}
                {((system?.memory.maxAllocatableRamMb ?? 0) / 1024).toFixed(1)} GB
                safety cap. You can create it now and stop another server before
                starting.
              </span>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#232A38] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#232A38] px-4 py-2 text-sm text-zinc-300 transition hover:bg-[#181D27]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 font-display text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Provisioning...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  {mode === "mrpack" ? "Create & Import Pack" : "Create & Download"}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
