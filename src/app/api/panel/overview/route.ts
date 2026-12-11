import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";

export async function GET() {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  try {
    const result = await proxyAgentJson("/api/system");
    return NextResponse.json(result.data, { status: result.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to reach Oracle agent" },
      { status: 502 }
    );
  }
}
