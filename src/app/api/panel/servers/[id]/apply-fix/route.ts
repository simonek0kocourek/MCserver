import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";
import type { CrashFixAction, ModrinthHit } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    action?: CrashFixAction;
    target?: string;
    value?: string;
  };

  const action = body.action;
  const target = String(body.target || "").trim();
  const value = body.value !== undefined ? String(body.value) : undefined;

  if (!action || (!target && action !== "start_server")) {
    return NextResponse.json(
      { error: "Missing action or target" },
      { status: 400 }
    );
  }

  if (action === "disable_mod") {
    const res = await proxyAgentJson<{ fileName?: string; enabled?: boolean; error?: string }>(
      `/api/servers/${encodeURIComponent(id)}/mods/${encodeURIComponent(target)}`,
      { method: "PATCH" }
    );
    if (!res.ok) return NextResponse.json(res.data, { status: res.status });
    return NextResponse.json({
      ok: true,
      message: `Toggled ${target} (${res.data.enabled ? "enabled" : "disabled"}).`,
    });
  }

  if (action === "delete_mod") {
    const res = await proxyAgentJson<{ error?: string }>(
      `/api/servers/${encodeURIComponent(id)}/mods/${encodeURIComponent(target)}`,
      { method: "DELETE" }
    );
    if (!res.ok) return NextResponse.json(res.data, { status: res.status });
    return NextResponse.json({ ok: true, message: `Deleted ${target}.` });
  }

  if (action === "install_mod") {
    const searchRes = await proxyAgentJson<{ hits?: ModrinthHit[]; error?: string }>(
      `/api/servers/${encodeURIComponent(id)}/mods/search?q=${encodeURIComponent(target)}&limit=1`
    );
    if (!searchRes.ok || !searchRes.data.hits?.length) {
      return NextResponse.json(
        { error: `Could not find compatible Modrinth package for "${target}"` },
        { status: 404 }
      );
    }
    const topHit = searchRes.data.hits[0];
    const installRes = await proxyAgentJson<{ error?: string }>(
      `/api/servers/${encodeURIComponent(id)}/mods/install`,
      {
        method: "POST",
        body: JSON.stringify({ projectId: topHit.projectId }),
      }
    );
    if (!installRes.ok) {
      return NextResponse.json(installRes.data, { status: installRes.status });
    }
    return NextResponse.json({
      ok: true,
      message: `Installed ${topHit.title} from Modrinth.`,
    });
  }

  if (action === "increase_ram") {
    const ramMb = Number(value || target);
    const res = await proxyAgentJson<{ error?: string }>(
      `/api/servers/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ ramMb }),
      }
    );
    if (!res.ok) return NextResponse.json(res.data, { status: res.status });
    return NextResponse.json({
      ok: true,
      message: `Updated server RAM allocation to ${(ramMb / 1024).toFixed(1)} GB.`,
    });
  }

  if (action === "update_config") {
    const res = await proxyAgentJson<{ error?: string }>(
      `/api/servers/${encodeURIComponent(id)}/config`,
      {
        method: "PUT",
        body: JSON.stringify({
          properties: { [target]: value ?? "" },
        }),
      }
    );
    if (!res.ok) return NextResponse.json(res.data, { status: res.status });
    return NextResponse.json({
      ok: true,
      message: `Updated ${target}=${value ?? ""} in server.properties.`,
    });
  }

  if (action === "start_server") {
    const res = await proxyAgentJson<{ error?: string }>(
      `/api/servers/${encodeURIComponent(id)}/power`,
      {
        method: "POST",
        body: JSON.stringify({ action: "start" }),
      }
    );
    if (!res.ok) return NextResponse.json(res.data, { status: res.status });
    return NextResponse.json({ ok: true, message: "Server starting." });
  }

  return NextResponse.json({ error: "Unsupported fix action" }, { status: 400 });
}
