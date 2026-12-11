import { NextResponse } from "next/server";
import { getBackendBaseUrl, requirePanelSession } from "@/lib/agent";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const secret = process.env.BACKEND_API_SECRET || "";
  const { id } = await context.params;
  const res = await fetch(
    `${getBackendBaseUrl()}/api/servers/${encodeURIComponent(id)}/icon`,
    {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
    }
  );
  if (!res.ok) {
    return NextResponse.json({ error: "Icon not found" }, { status: res.status });
  }
  const buf = await res.arrayBuffer();
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const secret = process.env.BACKEND_API_SECRET || "";
  const { id } = await context.params;
  const formData = await request.formData();

  const res = await fetch(
    `${getBackendBaseUrl()}/api/servers/${encodeURIComponent(id)}/icon`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      body: formData,
      cache: "no-store",
    }
  );
  const text = await res.text();
  try {
    return NextResponse.json(JSON.parse(text), { status: res.status });
  } catch {
    return NextResponse.json({ error: text }, { status: res.status });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const secret = process.env.BACKEND_API_SECRET || "";
  const { id } = await context.params;
  const res = await fetch(
    `${getBackendBaseUrl()}/api/servers/${encodeURIComponent(id)}/icon`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
    }
  );
  const text = await res.text();
  try {
    return NextResponse.json(JSON.parse(text), { status: res.status });
  } catch {
    return NextResponse.json({ error: text }, { status: res.status });
  }
}
