import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";

export async function GET() {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  try {
    const result = await proxyAgentJson("/api/servers");
    return NextResponse.json(result.data, { status: result.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch servers" },
      { status: 502 }
    );
  }
}

export async function POST(request: Request) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  try {
    const body = await request.json();
    const result = await proxyAgentJson("/api/servers", {
      method: "POST",
      body: JSON.stringify(body),
    });
    return NextResponse.json(result.data, { status: result.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create server" },
      { status: 502 }
    );
  }
}
