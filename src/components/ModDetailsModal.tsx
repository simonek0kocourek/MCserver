"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Package,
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

interface ProjectVersionItem {
  id: string;
  name: string;
  versionNumber: string;
  versionType: "release" | "beta" | "alpha" | string;
  datePublished: string;
  downloads: number;
  fileName: string | null;
  installed: boolean;
}

interface ProjectDetailsResponse {
  project: {
    id: string;
    slug: string;
    title: string;
    description: string;
    iconUrl: string | null;
    downloads: number;
    followers: number;
    categories: string[];
    projectType: string;
    modrinthUrl: string;
  };
  compatibleVersions: ProjectVersionItem[];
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ProjectDetailsResponse | null>(null);
  const [installingVersionId, setInstallingVersionId] = useState<string | null>(null);

  const projectId = target?.projectId ?? null;

  useEffect(() => {
    if (!open || !projectId) {
      setDetails(null);
      setError(null);
      return;
    }

    let cancelled = false;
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <AnimatedContent className="w-full max-w-xl">
        <div
          data-lenis-prevent
          className="mc-panel-glass flex max-h-[85vh] flex-col overflow-hidden rounded-2xl shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
            <div className="flex min-w-0 items-center gap-3.5">
              {displayIcon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={displayIcon}
                  alt={displayTitle}
                  className="h-12 w-12 shrink-0 rounded-xl border border-white/[0.1] bg-[#111317] object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#16181C] text-[#9AA6B8]">
                  <Package className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <h3 className="truncate font-display text-base font-bold text-white">
                  {displayTitle}
                </h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#9AA6B8]">
                  <span>
                    {server.software} {server.mcVersion}
                  </span>
                  {details?.project.downloads ? (
                    <>
                      <span>&middot;</span>
                      <span>
                        {(details.project.downloads / 1000).toFixed(1)}k downloads
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {details?.project.modrinthUrl && (
                <a
                  href={details.project.modrinthUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1BD96A]/18 px-3 py-1.5 font-display text-xs font-semibold text-[#86EFAC] transition hover:bg-[#1BD96A]/28"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Modrinth
                </a>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl p-1.5 text-[#9AA6B8] transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div data-lenis-prevent className="flex-1 space-y-4 overflow-y-auto p-5">
            {!projectId ? (
              <div className="rounded-xl bg-white/[0.04] p-4 text-xs leading-relaxed text-[#CBD5E1]">
                This JAR (<span className="font-mono text-white">{target.fileName}</span>) is
                a local or custom file without a linked Modrinth project, so version
                switching is unavailable.
              </div>
            ) : loading ? (
              <div className="flex items-center justify-center gap-2 py-12 font-mono text-xs text-[#A3B0C2]">
                <Loader2 className="h-4 w-4 animate-spin text-[#1BD96A]" />
                Loading Modrinth details &amp; compatible versions...
              </div>
            ) : error ? (
              <div className="rounded-xl bg-red-500/15 px-4 py-3 text-xs text-red-200">
                {error}
              </div>
            ) : details ? (
              <>
                {details.project.description && (
                  <p className="text-xs leading-relaxed text-[#D0D7E2]">
                    {details.project.description}
                  </p>
                )}

                {details.project.categories.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {details.project.categories.slice(0, 8).map((cat) => (
                      <span
                        key={cat}
                        className="rounded-lg bg-white/[0.06] px-2.5 py-0.5 font-mono text-[10px] capitalize text-[#CBD5E1]"
                      >
                        {cat}
                      </span>
                    ))}
                  </div>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#9AA6B8]">
                      Compatible Versions ({server.software} {server.mcVersion})
                    </h4>
                    <span className="font-mono text-[11px] text-[#9AA6B8]">
                      {details.compatibleVersions.length} available
                    </span>
                  </div>

                  {details.compatibleVersions.length === 0 ? (
                    <div className="rounded-xl bg-white/[0.04] p-5 text-center text-xs text-[#9AA6B8]">
                      No compatible builds found on Modrinth for {server.software}{" "}
                      {server.mcVersion}.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl bg-black/30">
                      {details.compatibleVersions.map((ver) => {
                        const isBusy = installingVersionId === ver.id;
                        const typeColor =
                          ver.versionType === "release"
                            ? "bg-[#1BD96A]/18 text-[#86EFAC]"
                            : ver.versionType === "beta"
                              ? "bg-amber-500/18 text-amber-300"
                              : "bg-red-500/18 text-red-300";
                        return (
                          <div
                            key={ver.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition hover:bg-white/[0.03]"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-mono text-xs font-semibold text-white">
                                  {ver.versionNumber}
                                </span>
                                <span
                                  className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] uppercase ${typeColor}`}
                                >
                                  {ver.versionType}
                                </span>
                              </div>
                              <div className="truncate font-mono text-[10px] text-[#9AA6B8]">
                                {ver.name !== ver.versionNumber ? `${ver.name} · ` : ""}
                                {ver.datePublished ? ver.datePublished.slice(0, 10) : ""}
                              </div>
                            </div>

                            {ver.installed ? (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1BD96A]/15 px-2.5 py-1 font-mono text-[11px] text-[#86EFAC]">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Installed
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={installingVersionId !== null}
                                onClick={() => void handleInstallVersion(ver)}
                                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#1BD96A] px-3 py-1.5 font-display text-[11px] font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Download className="h-3 w-3" />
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
              </>
            ) : null}
          </div>
        </div>
      </AnimatedContent>
    </div>
  );
}
