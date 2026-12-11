import { NextResponse } from "next/server";
import { getBackendWsBaseUrl, requirePanelSession } from "@/lib/agent";
import { createWsConsoleToken } from "@/lib/auth";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  const { token, expiresAt } = await createWsConsoleToken(id);
  const wsBase = getBackendWsBaseUrl();
  const wsUrl = `${wsBase}/ws/console/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`;

  return NextResponse.json({ wsUrl, expiresAt });
}
