import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";
import type { InstalledModItem, McServer } from "@/lib/types";

const MODRINTH_API = "https://api.modrinth.com/v2";

function getSearchTarget(software: string) {
  const s = software.toLowerCase();
  if (s === "paper") {
    return {
      folder: "plugins",
      projectTypes: ["plugin", "mod"],
      categories: ["paper", "spigot", "bukkit"],
    };
  }
  if (s === "fabric") {
    return {
      folder: "mods",
      projectTypes: ["mod"],
      categories: ["fabric"],
    };
  }
  if (s === "neoforge") {
    return {
      folder: "mods",
      projectTypes: ["mod"],
      categories: ["neoforge"],
    };
  }
  return null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") || "";
  const limit = Math.min(36, Math.max(1, Number(searchParams.get("limit") || "18")));
  const offset = Math.max(0, Number(searchParams.get("offset") || "0"));

  const [srvRes, installedRes] = await Promise.all([
    proxyAgentJson<{ server?: McServer }>(`/api/servers/${encodeURIComponent(id)}`),
    proxyAgentJson<{ items?: InstalledModItem[] }>(
      `/api/servers/${encodeURIComponent(id)}/mods`
    ),
  ]);

  const server = srvRes.data?.server;
  if (!srvRes.ok || !server) {
    return NextResponse.json({ error: "Server not found" }, { status: 404 });
  }

  const target = getSearchTarget(server.software);
  if (!target) {
    return NextResponse.json(
      { error: "Vanilla servers do not support Modrinth mods or plugins." },
      { status: 400 }
    );
  }

  const installedIds = new Set(
    (installedRes.data?.items || []).map((i) => i.projectId).filter(Boolean)
  );

  const facets = [
    [`versions:${server.mcVersion}`],
    target.categories.map((c) => `categories:${c}`),
    target.projectTypes.map((t) => `project_type:${t}`),
  ];

  const params = new URLSearchParams({
    query: q,
    limit: String(limit),
    offset: String(offset),
    index: q.trim() ? "relevance" : "downloads",
    facets: JSON.stringify(facets),
  });

  const mrRes = await fetch(`${MODRINTH_API}/search?${params.toString()}`, {
    headers: {
      "User-Agent": "mc-panel/1.0 (https://panel.sim0nek.com)",
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!mrRes.ok) {
    return NextResponse.json(
      { error: `Modrinth search error (${mrRes.status})` },
      { status: 502 }
    );
  }

  const data = (await mrRes.json()) as {
    total_hits?: number;
    hits?: {
      project_id: string;
      slug: string;
      title: string;
      description: string;
      author: string;
      downloads: number;
      follows?: number;
      date_modified?: string;
      icon_url: string | null;
      categories?: string[];
    }[];
  };

  return NextResponse.json({
    totalHits: data.total_hits || 0,
    folder: target.folder,
    hits: (data.hits || []).map((h) => ({
      projectId: h.project_id,
      slug: h.slug,
      title: h.title,
      description: h.description,
      author: h.author,
      downloads: h.downloads || 0,
      follows: h.follows || 0,
      dateModified: h.date_modified || "",
      iconUrl: h.icon_url || null,
      categories: h.categories || [],
      installed: installedIds.has(h.project_id),
    })),
  });
}
