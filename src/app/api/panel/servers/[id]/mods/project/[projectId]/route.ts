import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";
import type { InstalledModItem, McServer } from "@/lib/types";

const MODRINTH_API = "https://api.modrinth.com/v2";

function getLoaders(software: string): string[] {
  const s = software.toLowerCase();
  if (s === "paper") return ["paper", "purpur", "spigot", "bukkit"];
  if (s === "fabric") return ["fabric"];
  if (s === "neoforge") return ["neoforge"];
  return [];
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; projectId: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { id, projectId } = await context.params;

  try {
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

    const loaders = getLoaders(server.software);
    const headers = {
      "User-Agent": "mc-panel/1.0 (https://panel.sim0nek.com)",
      Accept: "application/json",
    };

    const [projRes, verRes] = await Promise.all([
      fetch(`${MODRINTH_API}/project/${encodeURIComponent(projectId)}`, {
        headers,
        cache: "no-store",
      }),
      fetch(
        `${MODRINTH_API}/project/${encodeURIComponent(projectId)}/version?` +
          new URLSearchParams({
            game_versions: JSON.stringify([server.mcVersion]),
            loaders: JSON.stringify(loaders),
          }).toString(),
        { headers, cache: "no-store" }
      ),
    ]);

    if (!projRes.ok) {
      return NextResponse.json({ error: "Modrinth project not found" }, { status: 404 });
    }

    const project = (await projRes.json()) as {
      id: string;
      slug: string;
      title: string;
      description?: string;
      body?: string;
      icon_url?: string | null;
      downloads?: number;
      followers?: number;
      categories?: string[];
      loaders?: string[];
      project_type?: string;
      client_side?: string;
      server_side?: string;
      published?: string;
      updated?: string;
      license?: { id?: string; name?: string } | null;
      gallery?: {
        url: string;
        featured?: boolean;
        title?: string | null;
        description?: string | null;
      }[];
    };

    const versions = verRes.ok
      ? ((await verRes.json()) as {
          id: string;
          name?: string;
          version_number: string;
          version_type?: string;
          date_published?: string;
          downloads?: number;
          changelog?: string | null;
          files?: { filename?: string; primary?: boolean }[];
        }[])
      : [];

    const installedItems = installedRes.data?.items || [];
    const installedForProject = installedItems.filter(
      (i) => i.projectId === project.id
    );
    const installedFileNames = new Set(
      installedForProject.map((i) => i.fileName.replace(/\.disabled$/, ""))
    );
    const installedVersionNums = new Set(
      installedForProject.map((i) => i.versionNumber).filter(Boolean)
    );

    const projectPath = project.project_type === "plugin" ? "plugin" : "mod";
    return NextResponse.json({
      project: {
        id: project.id,
        slug: project.slug,
        title: project.title,
        description: project.description || "",
        body: project.body || "",
        iconUrl: project.icon_url || null,
        downloads: project.downloads || 0,
        followers: project.followers || 0,
        categories: project.categories || [],
        loaders: project.loaders || [],
        projectType: project.project_type || "mod",
        clientSide: project.client_side || "unknown",
        serverSide: project.server_side || "unknown",
        published: project.published || "",
        updated: project.updated || "",
        license: project.license?.name || project.license?.id || "All Rights Reserved",
        gallery: (project.gallery || []).map((g) => ({
          url: g.url,
          featured: Boolean(g.featured),
          title: g.title || "",
          description: g.description || "",
        })),
        modrinthUrl: `https://modrinth.com/${projectPath}/${project.slug || project.id}`,
      },
      compatibleVersions: versions.slice(0, 40).map((v) => {
        const primary =
          v.files?.find((f) => f.primary && f.filename?.endsWith(".jar")) ||
          v.files?.find((f) => f.filename?.endsWith(".jar")) ||
          v.files?.[0];
        const fn = primary?.filename || null;
        return {
          id: v.id,
          name: v.name || v.version_number,
          versionNumber: v.version_number,
          versionType: v.version_type || "release",
          datePublished: v.date_published || "",
          downloads: v.downloads || 0,
          changelog: v.changelog || "",
          fileName: fn,
          installed:
            (fn ? installedFileNames.has(fn) : false) ||
            installedVersionNums.has(v.version_number),
        };
      }),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load project details" },
      { status: 500 }
    );
  }
}
