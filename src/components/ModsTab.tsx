"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileArchive,
  Filter,
  Loader2,
  Package,
  Power,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  InstalledModItem,
  McServer,
  ModrinthHit,
  MrpackImportResult,
  MrpackPreview,
} from "@/lib/types";

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ModsTab({ server }: { server: McServer }) {
  const [subTab, setSubTab] = useState<"browse" | "installed" | "mrpack">("browse");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ModrinthHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [installed, setInstalled] = useState<InstalledModItem[]>([]);
  const [folderName, setFolderName] = useState<string>("mods");
  const [loadingInstalled, setLoadingInstalled] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // .mrpack import state
  const [mrpackFile, setMrpackFile] = useState<File | null>(null);
  const [inspectingPack, setInspectingPack] = useState(false);
  const [packPreview, setPackPreview] = useState<MrpackPreview | null>(null);
  const [includeOptional, setIncludeOptional] = useState(true);
  const [showSkipped, setShowSkipped] = useState(false);
  const [importingPack, setImportingPack] = useState(false);

  const isVanilla = server.software === "vanilla";

  const loadInstalled = useCallback(async () => {
    if (isVanilla) return;
    setLoadingInstalled(true);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/mods`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        folder?: string;
        items?: InstalledModItem[];
      };
      if (res.ok) {
        if (data.folder) setFolderName(data.folder);
        setInstalled(data.items || []);
      }
    } finally {
      setLoadingInstalled(false);
    }
  }, [server.id, isVanilla]);

  const runSearch = useCallback(
    async (qText: string) => {
      if (isVanilla) return;
      setSearching(true);
      setFeedback(null);
      try {
        const res = await fetch(
          `/api/panel/servers/${encodeURIComponent(server.id)}/mods/search?q=${encodeURIComponent(qText)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          hits?: ModrinthHit[];
          folder?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Search failed");
        }
        if (data.folder) setFolderName(data.folder);
        setHits(data.hits || []);
      } catch (err) {
        setFeedback({
          type: "err",
          text: err instanceof Error ? err.message : "Modrinth search failed",
        });
      } finally {
        setSearching(false);
      }
    },
    [server.id, isVanilla]
  );

  useEffect(() => {
    setHits([]);
    setInstalled([]);
    setFeedback(null);
    setMrpackFile(null);
    setPackPreview(null);
    if (!isVanilla) {
      void loadInstalled();
      void runSearch("");
    }
  }, [server.id, isVanilla, loadInstalled, runSearch]);

  async function handleInstall(hit: ModrinthHit) {
    setInstallingId(hit.projectId);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/mods`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId: hit.projectId }),
        }
      );
      const data = (await res.json()) as {
        installed?: { fileName: string }[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Install failed");
      }
      const count = data.installed?.length || 1;
      setFeedback({
        type: "ok",
        text: `Installed ${hit.title} (${count} JAR${count > 1 ? "s" : ""} incl. dependencies) into /${folderName}. Restart server to load.`,
      });
      setHits((prev) =>
        prev.map((h) =>
          h.projectId === hit.projectId ? { ...h, installed: true } : h
        )
      );
      await loadInstalled();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Install failed",
      });
    } finally {
      setInstallingId(null);
    }
  }

  async function handleToggle(fileName: string) {
    setBusyFile(fileName);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/mods/${encodeURIComponent(fileName)}`,
        { method: "PATCH" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to toggle mod");
      await loadInstalled();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Toggle failed",
      });
    } finally {
      setBusyFile(null);
    }
  }

  async function handleDelete(fileName: string) {
    setBusyFile(fileName);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/mods/${encodeURIComponent(fileName)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to delete file");
      await loadInstalled();
      void runSearch(query);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Delete failed",
      });
    } finally {
      setBusyFile(null);
    }
  }

  async function handleInspectMrpack(file: File | null) {
    setMrpackFile(file);
    setPackPreview(null);
    setFeedback(null);
    setShowSkipped(false);
    if (!file) return;

    setInspectingPack(true);
    try {
      const tokRes = await fetch("/api/panel/upload-token", { cache: "no-store" });
      if (!tokRes.ok) throw new Error("Failed to authorize upload");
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
      if (!res.ok) throw new Error(data.error || "Failed to inspect .mrpack");
      setPackPreview(data);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to inspect .mrpack",
      });
      setMrpackFile(null);
    } finally {
      setInspectingPack(false);
    }
  }

  async function handleImportIntoExistingServer() {
    if (!mrpackFile) return;
    setImportingPack(true);
    setFeedback(null);
    try {
      const tokRes = await fetch("/api/panel/upload-token", { cache: "no-store" });
      if (!tokRes.ok) throw new Error("Failed to authorize upload");
      const { apiUrl, token } = (await tokRes.json()) as {
        apiUrl: string;
        token: string;
      };

      const fd = new FormData();
      fd.append("file", mrpackFile);
      fd.append("includeOptional", includeOptional ? "true" : "false");

      const res = await fetch(
        `${apiUrl}/api/servers/${encodeURIComponent(server.id)}/mrpack`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        }
      );
      const data = (await res.json()) as MrpackImportResult & { error?: string };
      if (!res.ok) throw new Error(data.error || "Modpack import failed");

      setFeedback({
        type: "ok",
        text: `Imported "${data.name}": ${data.importedCount} server-side files downloaded, ${data.skippedClientCount} client-only files skipped, ${data.overridesCount} overrides applied${data.failedCount > 0 ? ` (${data.failedCount} failed)` : ""}.`,
      });
      setMrpackFile(null);
      setPackPreview(null);
      await loadInstalled();
      setSubTab("installed");
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Modpack import failed",
      });
    } finally {
      setImportingPack(false);
    }
  }

  if (isVanilla) {
    return (
      <div className="rounded-xl border border-[#232A38] bg-[#12161D] p-8 text-center">
        <Package className="mx-auto mb-3 h-8 w-8 text-zinc-500" />
        <h3 className="font-display text-base font-semibold text-zinc-100">
          Vanilla Servers Do Not Support Mods or Plugins
        </h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-zinc-400">
          Create a <strong>Paper</strong> instance for plugins, or a{" "}
          <strong>Fabric</strong> / <strong>NeoForge</strong> instance for Modrinth mods
          and <code className="text-amber-300">.mrpack</code> modpacks.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#232A38] bg-[#12161D] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab("browse")}
            className={`rounded-lg px-3.5 py-1.5 font-display text-xs font-semibold transition ${
              subTab === "browse"
                ? "bg-amber-500 text-zinc-950"
                : "bg-[#181D27] text-zinc-300 hover:text-white"
            }`}
          >
            Browse Modrinth
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab("installed");
              void loadInstalled();
            }}
            className={`rounded-lg px-3.5 py-1.5 font-display text-xs font-semibold transition ${
              subTab === "installed"
                ? "bg-amber-500 text-zinc-950"
                : "bg-[#181D27] text-zinc-300 hover:text-white"
            }`}
          >
            Installed ({installed.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("mrpack")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-display text-xs font-semibold transition ${
              subTab === "mrpack"
                ? "bg-amber-500 text-zinc-950"
                : "bg-[#181D27] text-zinc-300 hover:text-white"
            }`}
          >
            <FileArchive className="h-3.5 w-3.5" />
            Import .mrpack
          </button>
        </div>

        <div className="font-mono text-xs text-zinc-400">
          Filtered for{" "}
          <span className="text-amber-400">
            {server.software} {server.mcVersion}
          </span>{" "}
          &rarr; /{folderName}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            feedback.type === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-red-500/30 bg-red-500/10 text-red-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {subTab === "browse" && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(query);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search Modrinth ${server.software === "paper" ? "plugins" : "mods"} for ${server.mcVersion}...`}
                className="w-full rounded-xl border border-[#232A38] bg-[#12161D] py-2.5 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/70 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-amber-500 px-5 py-2.5 font-display text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {searching ? "Searching..." : "Search"}
            </button>
          </form>

          {searching ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-xl border border-[#232A38] bg-[#12161D]"
                />
              ))}
            </div>
          ) : hits.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#232A38] bg-[#12161D] py-12 text-center text-sm text-zinc-500">
              No matching Modrinth projects found for {server.software}{" "}
              {server.mcVersion}.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {hits.map((hit) => {
                const isBusy = installingId === hit.projectId;
                return (
                  <div
                    key={hit.projectId}
                    className="flex flex-col justify-between rounded-xl border border-[#232A38] bg-[#12161D] p-4 transition hover:border-zinc-700"
                  >
                    <div className="flex gap-3.5">
                      {hit.iconUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={hit.iconUrl}
                          alt={hit.title}
                          className="h-12 w-12 shrink-0 rounded-lg border border-[#232A38] bg-[#0B0D11] object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#232A38] bg-[#181D27] text-zinc-500">
                          <Package className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="truncate font-display text-sm font-semibold text-zinc-100">
                            {hit.title}
                          </h4>
                          <span className="shrink-0 font-mono text-[11px] text-zinc-500">
                            {(hit.downloads / 1000).toFixed(0)}k dl
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                          {hit.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[#232A38]/70 pt-3">
                      <span className="font-mono text-[11px] text-zinc-500">
                        by {hit.author}
                      </span>
                      {hit.installed ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Installed
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={installingId !== null}
                          onClick={() => void handleInstall(hit)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1 font-display text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
                        >
                          {isBusy ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Installing...
                            </>
                          ) : (
                            <>
                              <Download className="h-3.5 w-3.5" />
                              Install
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === "installed" && (
        <div className="rounded-xl border border-[#232A38] bg-[#12161D]">
          {loadingInstalled ? (
            <div className="p-8 text-center font-mono text-xs text-zinc-500">
              Scanning /{folderName}...
            </div>
          ) : installed.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              No JAR files found in /{folderName}. Browse Modrinth or import a{" "}
              <code className="text-amber-300">.mrpack</code> file.
            </div>
          ) : (
            <div className="divide-y divide-[#232A38]">
              {installed.map((item) => {
                const busy = busyFile === item.fileName;
                return (
                  <div
                    key={item.fileName}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {item.iconUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.iconUrl}
                          alt={item.title}
                          className="h-9 w-9 shrink-0 rounded-lg border border-[#232A38] object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#232A38] bg-[#181D27] text-zinc-500">
                          <Package className="h-4 w-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`truncate font-display text-sm font-semibold ${
                              item.enabled ? "text-zinc-100" : "text-zinc-500 line-through"
                            }`}
                          >
                            {item.title}
                          </span>
                          {item.versionNumber && (
                            <span className="rounded bg-[#181D27] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                              {item.versionNumber}
                            </span>
                          )}
                          {item.isDependency && (
                            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                              dependency
                            </span>
                          )}
                        </div>
                        <div className="truncate font-mono text-[11px] text-zinc-500">
                          {item.fileName} &middot; {formatSize(item.sizeBytes)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggle(item.fileName)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
                          item.enabled
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                            : "border-[#232A38] bg-[#181D27] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" />
                        {item.enabled ? "Enabled" : "Disabled"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(item.fileName)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 font-mono text-xs text-red-300 transition hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === "mrpack" && (
        <div className="space-y-4 rounded-xl border border-[#232A38] bg-[#12161D] p-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              Import Modrinth Modpack (.mrpack)
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Automatically parses <code className="text-zinc-300">modrinth.index.json</code>,
              downloads only server-compatible mods into <code className="text-zinc-300">/{folderName}</code>,
              skips client-only mods &amp; resource/shader packs, and extracts server overrides.
            </p>
          </div>

          <label className="block cursor-pointer rounded-xl border border-dashed border-[#334155] bg-[#0B0D11] p-6 text-center transition hover:border-amber-500/60">
            <input
              type="file"
              accept=".mrpack,application/x-modrinth-modpack+zip"
              className="hidden"
              onChange={(e) => void handleInspectMrpack(e.target.files?.[0] || null)}
            />
            {inspectingPack ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
                <span className="font-mono text-xs text-zinc-300">
                  Analyzing .mrpack manifest...
                </span>
              </div>
            ) : mrpackFile && packPreview ? (
              <div className="flex flex-wrap items-center justify-between gap-3 text-left">
                <div>
                  <div className="font-display text-sm font-semibold text-zinc-100">
                    {packPreview.name}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-400">
                    {mrpackFile.name} &middot; MC {packPreview.mcVersion} &middot;{" "}
                    {packPreview.software.toUpperCase()}{" "}
                    {packPreview.loaderVersion || ""}
                  </div>
                </div>
                <span className="rounded border border-[#232A38] bg-[#181D27] px-3 py-1 font-mono text-xs text-zinc-300">
                  Choose another file
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <Upload className="h-6 w-6 text-amber-400" />
                <span className="font-display text-sm font-medium text-zinc-200">
                  Select a <code className="text-amber-300">.mrpack</code> archive
                </span>
                <span className="text-xs text-zinc-500">
                  Up to 100 MB &middot; Direct upload to Oracle backend
                </span>
              </div>
            )}
          </label>

          {packPreview && (
            <div className="space-y-3 rounded-xl border border-[#232A38] bg-[#0B0D11] p-4">
              {(packPreview.mcVersion !== server.mcVersion ||
                packPreview.software !== server.software) && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Modpack targets <strong>{packPreview.software} {packPreview.mcVersion}</strong>,
                    whereas this server runs <strong>{server.software} {server.mcVersion}</strong>.
                    You can still import server-side files or use &ldquo;New Server &rarr; Import .mrpack&rdquo;
                    to create a matching instance automatically.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                  <div className="text-base font-bold text-emerald-300">
                    {includeOptional
                      ? packPreview.serverFilesCount
                      : packPreview.serverFilesCount -
                        packPreview.optionalServerFilesCount}
                  </div>
                  <div className="text-[10px] uppercase text-emerald-400/90">
                    Server-side Downloads
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
                  <div className="text-base font-bold text-amber-300">
                    {packPreview.skippedClientCount}
                  </div>
                  <div className="text-[10px] uppercase text-amber-400/90">
                    Client-only Skipped
                  </div>
                </div>
                <div className="rounded-lg border border-[#232A38] bg-[#12161D] p-2.5">
                  <div className="text-base font-bold text-zinc-200">
                    {packPreview.overrideFilesCount}
                  </div>
                  <div className="text-[10px] uppercase text-zinc-400">
                    Overrides
                  </div>
                </div>
              </div>

              {packPreview.optionalServerFilesCount > 0 && (
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#232A38] bg-[#12161D] px-3 py-2 text-xs text-zinc-300">
                  <span>
                    Include optional server-side mods (
                    {packPreview.optionalServerFilesCount})
                  </span>
                  <input
                    type="checkbox"
                    checked={includeOptional}
                    onChange={(e) => setIncludeOptional(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                </label>
              )}

              {packPreview.skippedClientCount > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowSkipped((v) => !v)}
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-400 hover:text-zinc-200"
                  >
                    <Filter className="h-3 w-3 text-amber-400" />
                    {showSkipped ? "Hide" : "Show"} {packPreview.skippedClientCount}{" "}
                    skipped client-only entries
                    {showSkipped ? (
                      <ChevronUp className="h-3 w-3" />
                    ) : (
                      <ChevronDown className="h-3 w-3" />
                    )}
                  </button>
                  {showSkipped && (
                    <div className="mt-2 max-h-36 space-y-1 overflow-y-auto rounded-lg border border-[#232A38] bg-[#12161D] p-2.5 font-mono text-[11px] text-zinc-400">
                      {packPreview.skippedClientFiles.map((f, idx) => (
                        <div
                          key={`${f.path}-${idx}`}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate text-zinc-300">{f.fileName}</span>
                          <span className="shrink-0 text-[10px] text-amber-400/80">
                            {f.reason}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={importingPack}
                  onClick={() => void handleImportIntoExistingServer()}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 font-display text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
                >
                  {importingPack ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Downloading server-side mods...
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Import Server-Side Mods
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
