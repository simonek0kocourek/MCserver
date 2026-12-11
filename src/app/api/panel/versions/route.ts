import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";

export async function GET(request: Request) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { searchParams } = new URL(request.url);
  const software = searchParams.get("software") || "paper";

  try {
    const result = await proxyAgentJson(
      `/api/catalog/versions?software=${encodeURIComponent(software)}`
    );
    return NextResponse.json(result.data, { status: result.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch versions" },
      { status: 502 }
    );
  }
}
