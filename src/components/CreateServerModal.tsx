"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, Plus, X } from "lucide-react";
import type { McServer, ServerSoftware, SystemTelemetry } from "@/lib/types";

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
  const [name, setName] = useState("");
  const [software, setSoftware] = useState<ServerSoftware>("paper");
  const [versions, setVersions] = useState<VersionOption[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [mcVersion, setMcVersion] = useState("");
  const [ramMb, setRamMb] = useState(4096);
  const [port, setPort] = useState(25565);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!open) return;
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
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load versions");
          setVersions([]);
        }
      })
      .finally(() => {
        if (!cancelled) setVersionsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, software]);

  if (!open) return null;

  const projectedActiveRam = (system?.memory.activeAllocatedRamMb ?? 0) + ramMb;
  const exceedsLiveCap =
    system !== null && projectedActiveRam > system.memory.maxAllocatableRamMb;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/panel/servers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          software,
          mcVersion,
          ramMb,
          port,
        }),
      });
      const data = (await res.json()) as { server?: McServer; error?: string };
      if (!res.ok || !data.server) {
        throw new Error(data.error || "Failed to create server");
      }
      setName("");
      onCreated(data.server);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create server");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#232A38] bg-[#12161D] shadow-2xl">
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

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div>
            <label className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-zinc-400">
              Server Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Survival SMP"
              maxLength={48}
              required
              className="w-full rounded-lg border border-[#232A38] bg-[#0B0D11] px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/70 focus:outline-none"
            />
          </div>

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
                        {v.neoforgeVersion ? ` (NF ${v.neoforgeVersion})` : ""}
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
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="font-mono text-xs uppercase tracking-wider text-zinc-400">
                JVM Heap Allocation (Aikar G1GC)
              </label>
              <span className="font-mono text-sm font-semibold tabular-nums text-amber-400">
                {(ramMb / 1024).toFixed(1)} GB ({ramMb} MB)
              </span>
            </div>
            <input
              type="range"
              min={2048}
              max={maxSafeRamMb}
              step={512}
              value={Math.min(ramMb, maxSafeRamMb)}
              onChange={(e) => setRamMb(Number(e.target.value))}
              className="rack-slider w-full"
            />
            <div className="mt-1.5 flex justify-between font-mono text-[11px] text-zinc-500">
              <span>2.0 GB min</span>
              <span>Max safe single-VM cap: {(maxSafeRamMb / 1024).toFixed(1)} GB</span>
            </div>

            {exceedsLiveCap && (
              <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Note: Starting this alongside currently active servers would reach{" "}
                  {(projectedActiveRam / 1024).toFixed(1)} GB, exceeding the{" "}
                  {((system?.memory.maxAllocatableRamMb ?? 0) / 1024).toFixed(1)} GB
                  safety cap. You can still create it now and stop another server before
                  starting.
                </span>
              </div>
            )}
          </div>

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
              disabled={
                submitting ||
                !name.trim() ||
                !mcVersion ||
                availablePorts.length === 0
              }
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 font-display text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Create & Download
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
