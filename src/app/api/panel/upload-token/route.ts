import { NextResponse } from "next/server";
import { getBackendBaseUrl, requirePanelSession } from "@/lib/agent";
import { createRestUploadToken } from "@/lib/auth";

export async function GET() {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { token, expiresAt } = await createRestUploadToken();
  return NextResponse.json({
    apiUrl: getBackendBaseUrl(),
    token,
    expiresAt,
  });
}
