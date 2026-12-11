import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";

export async function GET(request: Request) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { searchParams } = new URL(request.url);
  const software = searchParams.get("software") || "paper";
  const mcVersion = searchParams.get("mcVersion") || "";

  if (!mcVersion) {
    return NextResponse.json({ error: "mcVersion is required" }, { status: 400 });
  }

  try {
    const result = await proxyAgentJson(
      `/api/catalog/loaders?software=${encodeURIComponent(software)}&mcVersion=${encodeURIComponent(mcVersion)}`
    );
    return NextResponse.json(result.data, { status: result.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch loaders" },
      { status: 502 }
    );
  }
}
