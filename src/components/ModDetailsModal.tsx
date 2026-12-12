"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Heart,
  History,
  Images,
  Info,
  Loader2,
  Monitor,
  Package,
  Server,
  X,
} from "lucide-react";
import AnimatedContent from "@/components/reactbits/AnimatedContent";
import type { McServer } from "@/lib/types";

export interface ModDetailsTarget {
  projectId: string | null;
  title: string;
  iconUrl: string | null;
  fileName?: string;
}

interface GalleryItem {
  url: string;
  featured: boolean;
  title: string;
  description: string;
}

interface ProjectVersionItem {
  id: string;
  name: string;
  versionNumber: string;
  versionType: "release" | "beta" | "alpha" | string;
  datePublished: string;
  downloads: number;
  changelog: string;
  fileName: string | null;
  installed: boolean;
}

interface ProjectDetailsResponse {
  project: {
    id: string;
    slug: string;
    title: string;
    description: string;
    body: string;
    iconUrl: string | null;
    downloads: number;
    followers: number;
    categories: string[];
    loaders: string[];
    projectType: string;
    clientSide: string;
    serverSide: string;
    published: string;
    updated: string;
    license: string;
    gallery: GalleryItem[];
    modrinthUrl: string;
  };
  compatibleVersions: ProjectVersionItem[];
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatDate(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function renderSimpleMarkdown(md: string) {
  if (!md.trim()) return null;
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={`${keyPrefix}-ul`}
        className="my-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#CBD5E1]"
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  const renderInline = (text: string): React.ReactNode => {
    // Strip basic HTML tags safely and format links/bold/code
    const clean = text.replace(/<[^>]+>/g, "");
    const parts = clean.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g);
    return parts.map((part, idx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return (
          <strong key={idx} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.startsWith("`") && part.endsWith("`")) {
        return (
          <code
            key={idx}
            className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-xs text-[#86EFAC]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (linkMatch) {
        return (
          <a
            key={idx}
            href={linkMatch[2]}
            target="_blank"
            rel="noreferrer"
            className="text-[#60A5FA] underline decoration-[#60A5FA]/40 hover:text-[#93C5FD]"
          >
            {linkMatch[1]}
          </a>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  lines.forEach((rawLine, i) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`l-${i}`);
      return;
    }
    // Markdown image
    const imgMatch = line.match(/^!\[([^\]]*)\]\((https?:\/\/[^)]+)\)$/);
    if (imgMatch) {
      flushList(`l-${i}`);
      blocks.push(
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`img-${i}`}
          src={imgMatch[2]}
          alt={imgMatch[1] || "Screenshot"}
          className="my-3 max-h-80 rounded-xl border border-white/[0.08] object-contain"
        />
      );
      return;
    }
    if (line.startsWith("### ")) {
      flushList(`l-${i}`);
      blocks.push(
        <h4 key={`h3-${i}`} className="mt-4 mb-1.5 font-display text-sm font-bold text-white">
          {renderInline(line.slice(4))}
        </h4>
      );
      return;
    }
    if (line.startsWith("## ")) {
      flushList(`l-${i}`);
      blocks.push(
        <h3 key={`h2-${i}`} className="mt-5 mb-2 font-display text-base font-bold text-white">
          {renderInline(line.slice(3))}
        </h3>
      );
      return;
    }
    if (line.startsWith("# ")) {
      flushList(`l-${i}`);
      blocks.push(
        <h2 key={`h1-${i}`} className="mt-5 mb-2 font-display text-xl font-bold text-white">
          {renderInline(line.slice(2))}
        </h2>
      );
      return;
    }
    if (/^[-*+]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*+]\s+/, ""));
      return;
    }
    flushList(`l-${i}`);
    blocks.push(
      <p key={`p-${i}`} className="my-2 text-sm leading-relaxed text-[#CBD5E1]">
        {renderInline(line)}
      </p>
    );
  });

  flushList("end");
  return blocks;
}

export default function ModDetailsModal({
  open,
  target,
  server,
  onClose,
  onInstalled,
}: {
  open: boolean;
  target: ModDetailsTarget | null;
  server: McServer;
  onClose: () => void;
  onInstalled: (msg: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<
    "overview" | "gallery" | "versions" | "changelog"
  >("overview");
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ProjectDetailsResponse | null>(null);
  const [installingVersionId, setInstallingVersionId] = useState<string | null>(null);

  const projectId = target?.projectId ?? null;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !projectId) {
      setDetails(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setActiveTab("overview");
    setGalleryIdx(0);
    setLoading(true);
    setError(null);
    setDetails(null);

    fetch(
      `/api/panel/servers/${encodeURIComponent(server.id)}/mods/project/${encodeURIComponent(projectId)}`,
      { cache: "no-store" }
    )
      .then(async (res) => {
        const data = (await res.json()) as ProjectDetailsResponse & { error?: string };
        if (!res.ok) throw new Error(data.error || "Failed to load Modrinth details");
        if (!cancelled) setDetails(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load details");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, projectId, server.id]);

  if (!open || !target) return null;

  async function handleInstallVersion(ver: ProjectVersionItem) {
    if (!details?.project.id) return;
    setInstallingVersionId(ver.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/mods`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId: details.project.id,
            versionId: ver.id,
          }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Version install failed");
      setDetails((prev) =>
        prev
          ? {
              ...prev,
              compatibleVersions: prev.compatibleVersions.map((v) => ({
                ...v,
                installed: v.id === ver.id,
              })),
            }
          : prev
      );
      onInstalled(
        `Installed ${details.project.title} ${ver.versionNumber} for ${server.software} ${server.mcVersion}. Restart server to apply.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Install failed");
    } finally {
      setInstallingVersionId(null);
    }
  }

  const displayIcon = details?.project.iconUrl || target.iconUrl;
  const displayTitle = details?.project.title || target.title;
  const gallery = details?.project.gallery || [];
  const latestCompat = details?.compatibleVersions?.[0] || null;
  const isAnyInstalled = Boolean(
    details?.compatibleVersions?.some((v) => v.installed)
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
    >
      <AnimatedContent className="w-full max-w-5xl">
        <div
          data-lenis-prevent
          className="flex h-[86vh] flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#12141C] shadow-2xl"
        >
          {/* Top Header (Image 3 style) */}
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] px-6 py-4">
            <div className="flex min-w-0 items-center gap-4">
              {displayIcon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={displayIcon}
                  alt={displayTitle}
                  className="h-14 w-14 shrink-0 rounded-full border border-white/[0.12] bg-[#0B0D12] object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-[#1B1F29] text-[#9AA6B8]">
                  <Package className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="truncate font-display text-xl font-bold text-white">
                  {displayTitle}
                </h2>
                <div className="text-xs text-[#9AA6B8]">
                  On <span className="font-semibold text-[#1BD96A]">Modrinth</span>
                </div>
                {details?.project.description && (
                  <p className="mt-0.5 truncate text-xs text-[#CBD5E1]">
                    {details.project.description}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="rounded-xl p-2 text-[#9AA6B8] transition hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Sub-Tabs Bar */}
          {projectId && details && (
            <div className="flex flex-wrap items-center gap-1 border-b border-white/[0.08] bg-[#0F1118] px-6 py-2.5">
              {(
                [
                  { id: "overview", label: "Overview", icon: Info },
                  {
                    id: "gallery",
                    label: `Gallery (${gallery.length})`,
                    icon: Images,
                  },
                  {
                    id: "versions",
                    label: `Versions (${details.compatibleVersions.length})`,
                    icon: History,
                  },
                  { id: "changelog", label: "Changelog", icon: FileText },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-display text-xs font-semibold transition ${
                      active
                        ? "bg-white/[0.1] text-white"
                        : "text-[#9AA6B8] hover:bg-white/[0.05] hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Main 2-Column Body */}
          {!projectId ? (
            <div className="flex flex-1 items-center justify-center p-8 text-center">
              <div className="max-w-md rounded-2xl bg-white/[0.04] p-6 text-sm text-[#CBD5E1]">
                <span className="font-mono text-white">{target.fileName}</span> is a
                local or custom JAR without a linked Modrinth project page.
              </div>
            </div>
          ) : loading ? (
            <div className="flex flex-1 items-center justify-center gap-2 font-mono text-xs text-[#A3B0C2]">
              <Loader2 className="h-5 w-5 animate-spin text-[#1BD96A]" />
              Loading Modrinth project details...
            </div>
          ) : error && !details ? (
            <div className="flex flex-1 items-center justify-center p-8">
              <div className="rounded-xl bg-red-500/15 px-4 py-3 text-xs text-red-200">
                {error}
              </div>
            </div>
          ) : details ? (
            <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_300px]">
              {/* Left Scrollable Content Column */}
              <div
                data-lenis-prevent
                className="overflow-y-auto border-b border-white/[0.08] p-6 lg:border-b-0 lg:border-r"
              >
                {error && (
                  <div className="mb-4 rounded-xl bg-red-500/15 px-4 py-2.5 text-xs text-red-200">
                    {error}
                  </div>
                )}

                {activeTab === "overview" && (
                  <div className="space-y-5">
                    {gallery.length > 0 && (
                      <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-black/50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={gallery[galleryIdx % gallery.length].url}
                          alt={gallery[galleryIdx % gallery.length].title || displayTitle}
                          className="max-h-[340px] w-full object-contain"
                        />
                        {gallery.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setGalleryIdx((i) => (i - 1 + gallery.length) % gallery.length)
                              }
                              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/70 p-2 text-white transition hover:bg-black"
                            >
                              <ChevronLeft className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setGalleryIdx((i) => (i + 1) % gallery.length)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/70 p-2 text-white transition hover:bg-black"
                            >
                              <ChevronRight className="h-4 w-4" />
                            </button>
                            <span className="absolute bottom-3 right-3 rounded-full bg-black/75 px-2.5 py-1 font-mono text-[11px] text-white">
                              {(galleryIdx % gallery.length) + 1} / {gallery.length}
                            </span>
                          </>
                        )}
                      </div>
                    )}

                    <div>{renderSimpleMarkdown(details.project.body)}</div>
                  </div>
                )}

                {activeTab === "gallery" && (
                  <div>
                    {gallery.length === 0 ? (
                      <div className="py-16 text-center text-sm text-[#9AA6B8]">
                        No gallery images uploaded for this project.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {gallery.map((img, i) => (
                          <a
                            key={img.url + i}
                            href={img.url}
                            target="_blank"
                            rel="noreferrer"
                            className="group overflow-hidden rounded-xl border border-white/[0.08] bg-black/40"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.url}
                              alt={img.title || `Gallery ${i + 1}`}
                              className="h-48 w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                            {img.title && (
                              <div className="px-3 py-2 text-xs font-medium text-[#E2E8F0]">
                                {img.title}
                              </div>
                            )}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "versions" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-white">
                        Compatible with {server.software} {server.mcVersion}
                      </h3>
                      <span className="font-mono text-xs text-[#9AA6B8]">
                        {details.compatibleVersions.length} builds
                      </span>
                    </div>

                    {details.compatibleVersions.length === 0 ? (
                      <div className="rounded-xl bg-white/[0.04] p-8 text-center text-sm text-[#9AA6B8]">
                        No compatible builds available for {server.software}{" "}
                        {server.mcVersion}.
                      </div>
                    ) : (
                      <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/[0.08] bg-[#0D1017]">
                        {details.compatibleVersions.map((ver) => {
                          const isBusy = installingVersionId === ver.id;
                          const badgeCls =
                            ver.versionType === "release"
                              ? "bg-[#1BD96A]/18 text-[#86EFAC]"
                              : ver.versionType === "beta"
                                ? "bg-amber-500/18 text-amber-300"
                                : "bg-red-500/18 text-red-300";
                          return (
                            <div
                              key={ver.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-white/[0.03]"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="truncate font-mono text-xs font-semibold text-white">
                                    {ver.versionNumber}
                                  </span>
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] uppercase ${badgeCls}`}
                                  >
                                    {ver.versionType}
                                  </span>
                                </div>
                                <div className="mt-0.5 truncate font-mono text-[11px] text-[#9AA6B8]">
                                  {ver.name !== ver.versionNumber ? `${ver.name} · ` : ""}
                                  {formatDate(ver.datePublished)}
                                </div>
                              </div>

                              {ver.installed ? (
                                <span className="inline-flex items-center gap-1 rounded-lg bg-[#1BD96A]/18 px-3 py-1.5 font-mono text-xs text-[#86EFAC]">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Installed
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={installingVersionId !== null}
                                  onClick={() => void handleInstallVersion(ver)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1BD96A] px-3 py-1.5 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:opacity-50"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Download className="h-3.5 w-3.5" />
                                  )}
                                  Download
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === "changelog" && (
                  <div className="space-y-4">
                    {details.compatibleVersions.length === 0 ? (
                      <div className="py-12 text-center text-sm text-[#9AA6B8]">
                        No compatible versions found.
                      </div>
                    ) : (
                      details.compatibleVersions.slice(0, 6).map((ver) => (
                        <div
                          key={ver.id}
                          className="rounded-xl border border-white/[0.08] bg-[#0D1017] p-4"
                        >
                          <div className="mb-2 flex items-center justify-between border-b border-white/[0.06] pb-2">
                            <span className="font-mono text-xs font-bold text-white">
                              {ver.versionNumber}
                            </span>
                            <span className="font-mono text-[11px] text-[#9AA6B8]">
                              {formatDate(ver.datePublished)}
                            </span>
                          </div>
                          {ver.changelog ? (
                            <div className="text-xs leading-relaxed text-[#CBD5E1]">
                              {renderSimpleMarkdown(ver.changelog)}
                            </div>
                          ) : (
                            <p className="text-xs text-[#7E8A9C]">
                              No changelog provided for this version.
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Right Sidebar Column (Image 3 style) */}
              <aside
                data-lenis-prevent
                className="flex flex-col gap-3 overflow-y-auto bg-[#0F1118] p-5"
              >
                {/* Total Downloads */}
                <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[#161923] px-4 py-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#60A5FA]/15 text-[#60A5FA]">
                    <Download className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold leading-tight text-white">
                      {formatCompact(details.project.downloads)}
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#9AA6B8]">
                      Total Downloads
                    </div>
                  </div>
                </div>

                {/* Followers */}
                <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-[#161923] px-4 py-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#60A5FA]/15 text-[#93C5FD]">
                    <Heart className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-display text-lg font-bold leading-tight text-white">
                      {formatCompact(details.project.followers)}
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#9AA6B8]">
                      Followers
                    </div>
                  </div>
                </div>

                {/* Server Compatibility Banner */}
                <div className="rounded-xl border border-white/[0.06] bg-[#161923] p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <CheckCircle2
                      className={`h-4 w-4 ${
                        latestCompat ? "text-[#1BD96A]" : "text-amber-400"
                      }`}
                    />
                    {latestCompat
                      ? "Works on your server"
                      : "No compatible build"}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#9AA6B8]">
                    {latestCompat
                      ? `Version ${latestCompat.versionNumber} supports ${server.software} ${server.mcVersion}.`
                      : `No build matched ${server.software} ${server.mcVersion}.`}
                  </p>
                </div>

                {/* Primary Actions */}
                {latestCompat && (
                  <button
                    type="button"
                    disabled={installingVersionId !== null || isAnyInstalled}
                    onClick={() => void handleInstallVersion(latestCompat)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F4E35] py-2.5 font-display text-xs font-bold text-[#86EFAC] transition hover:bg-[#1BD96A] hover:text-[#09130D] disabled:opacity-60"
                  >
                    {installingVersionId === latestCompat.id ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Installing...
                      </>
                    ) : isAnyInstalled ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Installed
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" />
                        Install Mod
                      </>
                    )}
                  </button>
                )}

                <a
                  href={details.project.modrinthUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.08] py-2.5 font-display text-xs font-semibold text-[#E2E8F0] transition hover:bg-white/[0.15] hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  View on Modrinth
                </a>

                {/* Metadata Card */}
                <div className="space-y-3 rounded-xl border border-white/[0.06] bg-[#161923] p-4 text-xs">
                  <div className="flex items-center gap-1.5 font-display text-xs font-bold text-white">
                    <Info className="h-3.5 w-3.5 text-[#9AA6B8]" />
                    Metadata
                  </div>

                  <div className="space-y-2 border-t border-white/[0.06] pt-2.5 text-[11px]">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[#9AA6B8]">License</span>
                      <span className="text-right font-medium text-[#E2E8F0]">
                        {details.project.license}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#9AA6B8]">Published</span>
                      <span className="text-[#E2E8F0]">
                        {formatDate(details.project.published)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#9AA6B8]">Last updated</span>
                      <span className="text-[#E2E8F0]">
                        {formatDate(details.project.updated)}
                      </span>
                    </div>
                  </div>

                  {details.project.categories.length > 0 && (
                    <div className="border-t border-white/[0.06] pt-2.5">
                      <div className="mb-1.5 text-[11px] text-[#9AA6B8]">
                        Categories
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {details.project.categories.slice(0, 6).map((cat) => (
                          <span
                            key={cat}
                            className="rounded-md bg-indigo-500/20 px-2 py-0.5 text-[10px] font-medium capitalize text-indigo-200"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {details.project.loaders.length > 0 && (
                    <div className="border-t border-white/[0.06] pt-2.5">
                      <div className="mb-1.5 text-[11px] text-[#9AA6B8]">
                        Loaders
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {details.project.loaders.slice(0, 6).map((ldr) => (
                          <span
                            key={ldr}
                            className="rounded-md bg-fuchsia-500/20 px-2 py-0.5 text-[10px] font-medium capitalize text-fuchsia-200"
                          >
                            {ldr}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="border-t border-white/[0.06] pt-2.5">
                    <div className="mb-1.5 text-[11px] text-[#9AA6B8]">
                      Environment
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {details.project.clientSide !== "unsupported" && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/20 px-2 py-0.5 text-[10px] font-medium text-sky-200">
                          <Monitor className="h-3 w-3" />
                          Client
                        </span>
                      )}
                      {details.project.serverSide !== "unsupported" && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#1BD96A]/20 px-2 py-0.5 text-[10px] font-medium text-[#86EFAC]">
                          <Server className="h-3 w-3" />
                          Server
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          ) : null}
        </div>
      </AnimatedContent>
    </div>
  );
}
