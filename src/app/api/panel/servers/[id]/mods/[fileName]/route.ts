import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string; fileName: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { id, fileName } = await context.params;
  const result = await proxyAgentJson(
    `/api/servers/${encodeURIComponent(id)}/mods/${encodeURIComponent(fileName)}`,
    { method: "PATCH" }
  );
  return NextResponse.json(result.data, { status: result.status });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; fileName: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { id, fileName } = await context.params;
  const result = await proxyAgentJson(
    `/api/servers/${encodeURIComponent(id)}/mods/${encodeURIComponent(fileName)}`,
    { method: "DELETE" }
  );
  return NextResponse.json(result.data, { status: result.status });
}
