"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsLeft,
  Download,
  FileArchive,
  Filter,
  Heart,
  Info,
  LayoutGrid,
  List,
  Loader2,
  Package,
  Power,
  Search,
  Trash2,
  Upload,
  X,
  Zap,
} from "lucide-react";
import AnimatedContent from "@/components/reactbits/AnimatedContent";
import ModDetailsModal, { type ModDetailsTarget } from "@/components/ModDetailsModal";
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

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatRelativeDate(iso?: string): string {
  if (!iso) return "—";
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "Today";
  const days = Math.floor(ms / (1000 * 60 * 60 * 24));
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} month${months > 1 ? "s" : ""} ago`;
  const years = Math.floor(months / 12);
  return `${years} year${years > 1 ? "s" : ""} ago`;
}

export default function ModsTab({ server }: { server: McServer }) {
  const [subTab, setSubTab] = useState<"browse" | "installed" | "mrpack">("browse");
  const [query, setQuery] = useState("");
  const [installedQuery, setInstalledQuery] = useState("");
  const [hits, setHits] = useState<ModrinthHit[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [page, setPage] = useState(1);
  const [goToInput, setGoToInput] = useState("1");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [searching, setSearching] = useState(false);
  const [installed, setInstalled] = useState<InstalledModItem[]>([]);
  const [folderName, setFolderName] = useState<string>("mods");
  const [loadingInstalled, setLoadingInstalled] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [busyFile, setBusyFile] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const [mrpackFile, setMrpackFile] = useState<File | null>(null);
  const [inspectingPack, setInspectingPack] = useState(false);
  const [packPreview, setPackPreview] = useState<MrpackPreview | null>(null);
  const [includeOptional, setIncludeOptional] = useState(true);
  const [showSkipped, setShowSkipped] = useState(false);
  const [importingPack, setImportingPack] = useState(false);
  const [uploadingJars, setUploadingJars] = useState(false);
  const [detailsTarget, setDetailsTarget] = useState<ModDetailsTarget | null>(null);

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

  const PAGE_SIZE = 18;

  const runSearch = useCallback(
    async (qText: string, targetPage = 1) => {
      if (isVanilla) return;
      const safePage = Math.max(1, targetPage);
      const offset = (safePage - 1) * PAGE_SIZE;
      setSearching(true);
      setFeedback(null);
      try {
        const res = await fetch(
          `/api/panel/servers/${encodeURIComponent(server.id)}/mods/search?q=${encodeURIComponent(qText)}&limit=${PAGE_SIZE}&offset=${offset}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          hits?: ModrinthHit[];
          totalHits?: number;
          folder?: string;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Search failed");
        if (data.folder) setFolderName(data.folder);
        setHits(data.hits || []);
        setTotalHits(data.totalHits || 0);
        setPage(safePage);
        setGoToInput(String(safePage));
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

  const totalPages = Math.max(1, Math.ceil(totalHits / PAGE_SIZE));

  useEffect(() => {
    setHits([]);
    setInstalled([]);
    setInstalledQuery("");
    setFeedback(null);
    setMrpackFile(null);
    setPackPreview(null);
    if (!isVanilla) {
      void loadInstalled();
      void runSearch("");
    }
  }, [server.id, isVanilla, loadInstalled, runSearch]);

  const filteredInstalled = useMemo(() => {
    const q = installedQuery.trim().toLowerCase();
    if (!q) return installed;
    return installed.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        (item.versionNumber || "").toLowerCase().includes(q)
    );
  }, [installed, installedQuery]);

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
      if (!res.ok) throw new Error(data.error || "Install failed");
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

  async function handleUploadLocalJars(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const jars = Array.from(fileList).filter((f) =>
      f.name.toLowerCase().endsWith(".jar")
    );
    if (jars.length === 0) {
      setFeedback({ type: "err", text: "Please select one or more .jar files." });
      return;
    }

    setUploadingJars(true);
    setFeedback(null);
    try {
      const tokRes = await fetch("/api/panel/upload-token", { cache: "no-store" });
      if (!tokRes.ok) throw new Error("Failed to authorize upload");
      const { apiUrl, token } = (await tokRes.json()) as {
        apiUrl: string;
        token: string;
      };

      const fd = new FormData();
      for (const f of jars) {
        fd.append("files", f);
      }

      const res = await fetch(
        `${apiUrl}/api/servers/${encodeURIComponent(server.id)}/mods/upload`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        }
      );
      const data = (await res.json()) as {
        uploaded?: string[];
        folder?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Upload failed");
      const count = data.uploaded?.length || jars.length;
      setFeedback({
        type: "ok",
        text: `Uploaded ${count} JAR file${count > 1 ? "s" : ""} from PC into /${data.folder || folderName}. Restart server to load.`,
      });
      await loadInstalled();
      setSubTab("installed");
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Upload failed",
      });
    } finally {
      setUploadingJars(false);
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
      <div className="mc-panel-glass rounded-2xl p-10 text-center">
        <Package className="mx-auto mb-3 h-8 w-8 text-zinc-500" />
        <h3 className="font-display text-base font-semibold text-zinc-100">
          Vanilla Servers Do Not Support Mods or Plugins
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-400">
          Create a <strong>Paper</strong> instance for plugins, or a{" "}
          <strong>Fabric</strong> / <strong>NeoForge</strong> instance for Modrinth mods
          and <code className="text-[#6EE7A8]">.mrpack</code> modpacks.
        </p>
      </div>
    );
  }

  return (
    <AnimatedContent className="space-y-4">
      <div className="mc-panel-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-2.5">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-black/30 p-1">
          <button
            type="button"
            onClick={() => setSubTab("browse")}
            className={`rounded-lg px-4 py-2 font-display text-xs font-bold transition ${
              subTab === "browse"
                ? "bg-[#1BD96A] text-[#09130D]"
                : "text-zinc-300 hover:text-white"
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
            className={`rounded-lg px-4 py-2 font-display text-xs font-bold transition ${
              subTab === "installed"
                ? "bg-[#1BD96A] text-[#09130D]"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            Installed ({installed.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("mrpack")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-display text-xs font-bold transition ${
              subTab === "mrpack"
                ? "bg-[#1BD96A] text-[#09130D]"
                : "text-zinc-300 hover:text-white"
            }`}
          >
            <FileArchive className="h-3.5 w-3.5" />
            Import .mrpack
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/[0.08] px-3.5 py-2 font-display text-xs font-semibold text-[#E2E8F0] transition hover:bg-white/[0.15] hover:text-white">
            <input
              type="file"
              accept=".jar"
              multiple
              disabled={uploadingJars}
              className="hidden"
              onChange={(e) => {
                void handleUploadLocalJars(e.target.files);
                e.target.value = "";
              }}
            />
            {uploadingJars ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1BD96A]" />
            ) : (
              <Upload className="h-3.5 w-3.5 text-[#1BD96A]" />
            )}
            {uploadingJars ? "Uploading..." : "Upload .jar from PC"}
          </label>
          <div className="font-mono text-xs text-zinc-400">
            Target:{" "}
            <span className="text-[#6EE7A8]">
              {server.software} {server.mcVersion}
            </span>{" "}
            &rarr; /{folderName}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs ${
            feedback.type === "ok"
              ? "border-[#1BD96A]/30 bg-[#1BD96A]/10 text-[#6EE7A8]"
              : "border-red-500/30 bg-red-500/10 text-red-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {subTab === "browse" && (
        <div className="space-y-4">
          {/* Clean full-width search bar (Image 2 style, without extra filter bar) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(query, 1);
            }}
            className="flex gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA6B8]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Enter ${server.software === "paper" ? "plugin" : "mod"} name...`}
                className="w-full rounded-xl border border-white/[0.08] bg-[#11141C]/90 py-3 pl-11 pr-4 text-sm text-white placeholder:text-[#7E8A9C] focus:border-[#1BD96A]/70 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-[#1BD96A] px-5 py-3 font-display text-sm font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:opacity-50"
            >
              {searching ? "Searching..." : "Search"}
            </button>
          </form>

          {/* Pagination + Grid/List View Bar (Image 2 style) */}
          <div className="mc-panel-glass flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5">
            <div className="hidden font-mono text-xs text-[#9AA6B8] sm:block">
              {totalHits.toLocaleString()} results
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={searching || page <= 1}
                onClick={() => void runSearch(query, 1)}
                title="First page"
                className="rounded-lg p-1.5 text-[#9AA6B8] transition hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
              >
                <ChevronsLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={searching || page <= 1}
                onClick={() => void runSearch(query, page - 1)}
                title="Previous page"
                className="rounded-lg p-1.5 text-[#9AA6B8] transition hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              {Array.from(
                { length: Math.min(3, totalPages) },
                (_, i) => Math.max(1, Math.min(page - 1, totalPages - 2)) + i
              )
                .filter((p) => p <= totalPages)
                .map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={searching}
                    onClick={() => void runSearch(query, p)}
                    className={`h-7 min-w-[28px] rounded-lg px-2 font-mono text-xs font-semibold transition ${
                      p === page
                        ? "bg-[#3B82F6] text-white"
                        : "bg-white/[0.05] text-[#CBD5E1] hover:bg-white/[0.12] hover:text-white"
                    }`}
                  >
                    {p}
                  </button>
                ))}

              <button
                type="button"
                disabled={searching || page >= totalPages}
                onClick={() => void runSearch(query, page + 1)}
                title="Next page"
                className="rounded-lg p-1.5 text-[#9AA6B8] transition hover:bg-white/[0.08] hover:text-white disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = Math.max(
                    1,
                    Math.min(totalPages, Number(goToInput) || 1)
                  );
                  void runSearch(query, num);
                }}
                className="ml-2 hidden items-center gap-1.5 sm:flex"
              >
                <span className="text-xs text-[#9AA6B8]">Go to:</span>
                <input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={goToInput}
                  onChange={(e) => setGoToInput(e.target.value)}
                  className="w-14 rounded-lg bg-black/40 px-2 py-1 text-center font-mono text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#3B82F6]"
                />
                <button
                  type="submit"
                  disabled={searching}
                  className="rounded-lg bg-[#3B82F6]/25 px-2.5 py-1 font-display text-xs font-semibold text-[#93C5FD] transition hover:bg-[#3B82F6]/40 hover:text-white"
                >
                  Go
                </button>
              </form>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg bg-black/35 p-1">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                title="Grid view"
                className={`rounded-md p-1.5 transition ${
                  viewMode === "grid"
                    ? "bg-[#3B82F6]/30 text-white"
                    : "text-[#9AA6B8] hover:text-white"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                title="List view"
                className={`rounded-md p-1.5 transition ${
                  viewMode === "list"
                    ? "bg-[#3B82F6]/30 text-white"
                    : "text-[#9AA6B8] hover:text-white"
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {searching ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="mc-panel-glass h-56 animate-pulse rounded-2xl"
                />
              ))}
            </div>
          ) : hits.length === 0 ? (
            <div className="mc-panel-glass rounded-2xl py-12 text-center text-sm text-[#9AA6B8]">
              No matching Modrinth projects found for {server.software}{" "}
              {server.mcVersion}.
            </div>
          ) : (
            <div
              className={
                viewMode === "grid"
                  ? "grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
                  : "space-y-3"
              }
            >
              {hits.map((hit) => {
                const isBusy = installingId === hit.projectId;
                return (
                  <div
                    key={hit.projectId}
                    className="mc-panel-glass flex flex-col justify-between rounded-2xl p-4 transition hover:border-white/[0.15]"
                  >
                    <div>
                      <div className="flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setDetailsTarget({
                              projectId: hit.projectId,
                              title: hit.title,
                              iconUrl: hit.iconUrl,
                            })
                          }
                          className="shrink-0 transition hover:opacity-85"
                        >
                          {hit.iconUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={hit.iconUrl}
                              alt={hit.title}
                              className="h-11 w-11 rounded-xl border border-white/[0.1] bg-[#0B0D12] object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-[#16181C] text-[#9AA6B8]">
                              <Package className="h-5 w-5" />
                            </div>
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              setDetailsTarget({
                                projectId: hit.projectId,
                                title: hit.title,
                                iconUrl: hit.iconUrl,
                              })
                            }
                            className="block w-full truncate text-left font-display text-sm font-bold text-white transition hover:text-[#6EE7A8]"
                          >
                            {hit.title}
                          </button>
                          <div className="mt-1 flex items-center gap-1.5">
                            <span className="rounded-md bg-[#1BD96A]/18 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#86EFAC]">
                              Modrinth
                            </span>
                            <span className="truncate font-mono text-[10px] text-[#9AA6B8]">
                              by {hit.author}
                            </span>
                          </div>
                        </div>
                      </div>

                      <p className="mt-3 line-clamp-2 min-h-[2.25rem] text-xs leading-relaxed text-[#A3B0C2]">
                        {hit.description}
                      </p>
                    </div>

                    <div className="mt-4 space-y-2.5">
                      {/* Dark Inset Stats Strip (Image 2 style) */}
                      <div className="grid grid-cols-3 divide-x divide-white/[0.06] rounded-xl bg-black/35 py-2 text-center">
                        <div className="px-1">
                          <Download className="mx-auto mb-0.5 h-3.5 w-3.5 text-[#9AA6B8]" />
                          <div className="font-mono text-[11px] font-semibold text-white">
                            {formatCompactCount(hit.downloads)}
                          </div>
                        </div>
                        <div className="px-1">
                          <Heart className="mx-auto mb-0.5 h-3.5 w-3.5 text-[#9AA6B8]" />
                          <div className="font-mono text-[11px] font-semibold text-white">
                            {formatCompactCount(hit.follows ?? 0)}
                          </div>
                        </div>
                        <div className="px-1">
                          <Calendar className="mx-auto mb-0.5 h-3.5 w-3.5 text-[#9AA6B8]" />
                          <div className="truncate font-mono text-[11px] font-semibold text-white">
                            {formatRelativeDate(hit.dateModified)}
                          </div>
                        </div>
                      </div>

                      {/* Split Action Buttons: View + Quick install */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDetailsTarget({
                              projectId: hit.projectId,
                              title: hit.title,
                              iconUrl: hit.iconUrl,
                            })
                          }
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.07] py-2 font-display text-xs font-semibold text-[#E2E8F0] transition hover:bg-white/[0.14] hover:text-white"
                        >
                          <Info className="h-3.5 w-3.5" />
                          View
                        </button>

                        {hit.installed ? (
                          <span className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1BD96A]/18 py-2 font-display text-xs font-semibold text-[#86EFAC]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Installed
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={installingId !== null}
                            onClick={() => void handleInstall(hit)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1F4E35] py-2 font-display text-xs font-semibold text-[#86EFAC] transition hover:bg-[#1BD96A] hover:text-[#09130D] disabled:opacity-50"
                          >
                            {isBusy ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Installing...
                              </>
                            ) : (
                              <>
                                <Zap className="h-3.5 w-3.5" />
                                Quick install
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === "installed" && (
        <div className="space-y-3">
          {!loadingInstalled && installed.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA6B8]" />
                <input
                  type="text"
                  value={installedQuery}
                  onChange={(e) => setInstalledQuery(e.target.value)}
                  placeholder={`Search ${installed.length} installed ${server.software === "paper" ? "plugins" : "mods"}...`}
                  className="w-full rounded-xl border border-white/[0.08] bg-[#0D1016]/85 py-2.5 pl-11 pr-9 text-sm text-white placeholder:text-[#7E8A9C] focus:border-[#1BD96A]/70 focus:outline-none"
                />
                {installedQuery && (
                  <button
                    type="button"
                    onClick={() => setInstalledQuery("")}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#9AA6B8] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <span className="font-mono text-xs text-[#A3B0C2]">
                {filteredInstalled.length} / {installed.length} shown
              </span>
            </div>
          )}

          <div className="mc-panel-glass overflow-hidden rounded-2xl">
            {loadingInstalled ? (
              <div className="flex items-center justify-center gap-2 p-10 font-mono text-xs text-[#A3B0C2]">
                <Loader2 className="h-4 w-4 animate-spin text-[#1BD96A]" />
                Scanning /{folderName} &amp; syncing Modrinth icons...
              </div>
            ) : installed.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#A3B0C2]">
                No JAR files found in /{folderName}. Browse Modrinth or import a{" "}
                <code className="text-[#6EE7A8]">.mrpack</code> file.
              </div>
            ) : filteredInstalled.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#A3B0C2]">
                No installed {server.software === "paper" ? "plugins" : "mods"} match{" "}
                <span className="font-mono text-white">&ldquo;{installedQuery}&rdquo;</span>.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.07]">
                {filteredInstalled.map((item) => {
                  const busy = busyFile === item.fileName;
                  return (
                    <div
                      key={item.fileName}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-white/[0.03]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setDetailsTarget({
                              projectId: item.projectId,
                              title: item.title,
                              iconUrl: item.iconUrl,
                              fileName: item.fileName,
                            })
                          }
                          title={`View ${item.title} details & versions`}
                          className="shrink-0 transition hover:opacity-85"
                        >
                          {item.iconUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.iconUrl}
                              alt={item.title}
                              className="h-10 w-10 rounded-xl border border-white/[0.1] bg-[#111317] object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/[0.08] bg-[#16181C] text-[#9AA6B8]">
                              <Package className="h-4 w-4" />
                            </div>
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setDetailsTarget({
                                  projectId: item.projectId,
                                  title: item.title,
                                  iconUrl: item.iconUrl,
                                  fileName: item.fileName,
                                })
                              }
                              className={`truncate text-left font-display text-sm font-semibold transition hover:text-[#6EE7A8] ${
                                item.enabled ? "text-white" : "text-zinc-500 line-through"
                              }`}
                            >
                              {item.title}
                            </button>
                            {item.versionNumber && (
                              <span className="rounded-md bg-white/[0.07] px-2 py-0.5 font-mono text-[10px] text-[#CBD5E1]">
                                {item.versionNumber}
                              </span>
                            )}
                            {item.isDependency && (
                              <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                                dependency
                              </span>
                            )}
                          </div>
                          <div className="truncate font-mono text-[11px] text-[#9AA6B8]">
                            {item.fileName} &middot; {formatSize(item.sizeBytes)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggle(item.fileName)}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-mono text-xs transition ${
                            item.enabled
                              ? "bg-[#1BD96A]/18 text-[#86EFAC] hover:bg-[#1BD96A]/28"
                              : "bg-white/[0.07] text-[#A3B0C2] hover:text-white"
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                          {item.enabled ? "Enabled" : "Disabled"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(item.fileName)}
                          className="inline-flex items-center gap-1 rounded-xl bg-red-500/15 px-3 py-1.5 font-mono text-xs text-red-300 transition hover:bg-red-500/25"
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
        </div>
      )}

      {subTab === "mrpack" && (
        <div className="mc-panel-glass space-y-4 rounded-2xl p-5">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Import Modrinth Modpack (.mrpack)
            </h3>
            <p className="mt-1 text-xs text-zinc-400">
              Automatically parses <code className="text-zinc-200">modrinth.index.json</code>,
              downloads only server-compatible mods into <code className="text-zinc-200">/{folderName}</code>,
              skips client-only mods &amp; resource/shader packs, and extracts server overrides.
            </p>
          </div>

          <label className="block cursor-pointer rounded-2xl border border-dashed border-white/15 bg-[#111317] p-6 text-center transition hover:border-[#1BD96A]/60">
            <input
              type="file"
              accept=".mrpack,application/x-modrinth-modpack+zip"
              className="hidden"
              onChange={(e) => void handleInspectMrpack(e.target.files?.[0] || null)}
            />
            {inspectingPack ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="h-6 w-6 animate-spin text-[#1BD96A]" />
                <span className="font-mono text-xs text-zinc-300">
                  Analyzing .mrpack manifest...
                </span>
              </div>
            ) : mrpackFile && packPreview ? (
              <div className="flex flex-wrap items-center justify-between gap-3 text-left">
                <div>
                  <div className="font-display text-sm font-bold text-white">
                    {packPreview.name}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-400">
                    {mrpackFile.name} &middot; MC {packPreview.mcVersion} &middot;{" "}
                    {packPreview.software.toUpperCase()}{" "}
                    {packPreview.loaderVersion || ""}
                  </div>
                </div>
                <span className="rounded-xl border border-white/[0.08] bg-[#22252B] px-3 py-1.5 font-mono text-xs text-zinc-200">
                  Choose another file
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1.5">
                <Upload className="h-6 w-6 text-[#1BD96A]" />
                <span className="font-display text-sm font-semibold text-zinc-200">
                  Select a <code className="text-[#6EE7A8]">.mrpack</code> archive
                </span>
                <span className="text-xs text-zinc-500">
                  Up to 100 MB &middot; Direct upload to Oracle backend
                </span>
              </div>
            )}
          </label>

          {packPreview && (
            <div className="space-y-3 rounded-2xl border border-white/[0.06] bg-[#16181C] p-4">
              {(packPreview.mcVersion !== server.mcVersion ||
                packPreview.software !== server.software) && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Modpack targets <strong>{packPreview.software} {packPreview.mcVersion}</strong>,
                    whereas this server runs <strong>{server.software} {server.mcVersion}</strong>.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5 text-center font-mono text-xs">
                <div className="rounded-xl border border-[#1BD96A]/30 bg-[#1BD96A]/10 p-3">
                  <div className="text-base font-bold text-[#6EE7A8]">
                    {includeOptional
                      ? packPreview.serverFilesCount
                      : packPreview.serverFilesCount -
                        packPreview.optionalServerFilesCount}
                  </div>
                  <div className="text-[10px] uppercase text-[#1BD96A]">
                    Server-side Downloads
                  </div>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                  <div className="text-base font-bold text-amber-300">
                    {packPreview.skippedClientCount}
                  </div>
                  <div className="text-[10px] uppercase text-amber-400">
                    Client-only Skipped
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-[#22252B] p-3">
                  <div className="text-base font-bold text-zinc-100">
                    {packPreview.overrideFilesCount}
                  </div>
                  <div className="text-[10px] uppercase text-zinc-400">
                    Overrides
                  </div>
                </div>
              </div>

              {packPreview.optionalServerFilesCount > 0 && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.06] bg-[#22252B] px-3.5 py-2.5 text-xs text-zinc-300">
                  <span>
                    Include optional server-side mods (
                    {packPreview.optionalServerFilesCount})
                  </span>
                  <input
                    type="checkbox"
                    checked={includeOptional}
                    onChange={(e) => setIncludeOptional(e.target.checked)}
                    className="h-4 w-4 accent-[#1BD96A]"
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
                    <div className="mt-2 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-white/[0.06] bg-[#111317] p-3 font-mono text-[11px] text-zinc-400">
                      {packPreview.skippedClientFiles.map((f, idx) => (
                        <div
                          key={`${f.path}-${idx}`}
                          className="flex items-center justify-between gap-2"
                        >
                          <span className="truncate text-zinc-200">{f.fileName}</span>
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
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1BD96A] px-4 py-2.5 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:opacity-50"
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

      <ModDetailsModal
        open={Boolean(detailsTarget)}
        target={detailsTarget}
        server={server}
        onClose={() => setDetailsTarget(null)}
        onInstalled={(msg) => {
          setFeedback({ type: "ok", text: msg });
          void loadInstalled();
        }}
      />
    </AnimatedContent>
  );
}
