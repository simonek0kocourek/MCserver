import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  const result = await proxyAgentJson(`/api/servers/${encodeURIComponent(id)}/mods`);
  return NextResponse.json(result.data, { status: result.status });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  const body = await request.json();
  const result = await proxyAgentJson(
    `/api/servers/${encodeURIComponent(id)}/mods/install`,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
  return NextResponse.json(result.data, { status: result.status });
}
