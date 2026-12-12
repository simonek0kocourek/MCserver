import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";
import type { McServer } from "@/lib/types";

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
  const agentRes = await proxyAgentJson(
    `/api/servers/${encodeURIComponent(id)}/mods/project/${encodeURIComponent(projectId)}`
  );
  if (agentRes.ok) {
    return NextResponse.json(agentRes.data, { status: agentRes.status });
  }

  // Fallback directly to Modrinth API if mc-agent hasn't restarted yet
  try {
    const srvRes = await proxyAgentJson<{ server?: McServer }>(
      `/api/servers/${encodeURIComponent(id)}`
    );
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
      icon_url?: string | null;
      downloads?: number;
      followers?: number;
      categories?: string[];
      project_type?: string;
    };
    const versions = verRes.ok
      ? ((await verRes.json()) as {
          id: string;
          name?: string;
          version_number: string;
          version_type?: string;
          date_published?: string;
          downloads?: number;
          files?: { filename?: string; primary?: boolean }[];
        }[])
      : [];

    const projectPath = project.project_type === "plugin" ? "plugin" : "mod";
    return NextResponse.json({
      project: {
        id: project.id,
        slug: project.slug,
        title: project.title,
        description: project.description || "",
        iconUrl: project.icon_url || null,
        downloads: project.downloads || 0,
        followers: project.followers || 0,
        categories: project.categories || [],
        projectType: project.project_type || "mod",
        modrinthUrl: `https://modrinth.com/${projectPath}/${project.slug || project.id}`,
      },
      compatibleVersions: versions.slice(0, 40).map((v) => {
        const primary =
          v.files?.find((f) => f.primary && f.filename?.endsWith(".jar")) ||
          v.files?.find((f) => f.filename?.endsWith(".jar")) ||
          v.files?.[0];
        return {
          id: v.id,
          name: v.name || v.version_number,
          versionNumber: v.version_number,
          versionType: v.version_type || "release",
          datePublished: v.date_published || "",
          downloads: v.downloads || 0,
          fileName: primary?.filename || null,
          installed: false,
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
