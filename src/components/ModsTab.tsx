"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  Loader2,
  Package,
  Power,
  Search,
  Trash2,
} from "lucide-react";
import type { InstalledModItem, McServer, ModrinthHit } from "@/lib/types";

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ModsTab({ server }: { server: McServer }) {
  const [subTab, setSubTab] = useState<"browse" | "installed">("browse");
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

  if (isVanilla) {
    return (
      <div className="rounded-xl border border-[#232A38] bg-[#12161D] p-8 text-center">
        <Package className="mx-auto mb-3 h-8 w-8 text-zinc-500" />
        <h3 className="font-display text-base font-semibold text-zinc-100">
          Vanilla Servers Do Not Support Mods or Plugins
        </h3>
        <p className="mx-auto mt-1 max-w-md text-sm text-zinc-400">
          Create a <strong>Paper</strong> instance for plugins, or a{" "}
          <strong>Fabric</strong> / <strong>NeoForge</strong> instance for Modrinth mods.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#232A38] bg-[#12161D] p-3">
        <div className="flex items-center gap-2">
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

      {subTab === "browse" ? (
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
      ) : (
        <div className="rounded-xl border border-[#232A38] bg-[#12161D]">
          {loadingInstalled ? (
            <div className="p-8 text-center font-mono text-xs text-zinc-500">
              Scanning /{folderName}...
            </div>
          ) : installed.length === 0 ? (
            <div className="p-10 text-center text-sm text-zinc-500">
              No JAR files found in /{folderName}. Switch to Browse Modrinth to install
              one.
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
    </div>
  );
}
