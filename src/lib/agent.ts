import { NextResponse } from "next/server";
import { isAuthenticated } from "./auth";

export function getBackendBaseUrl(): string {
  const raw = process.env.BACKEND_API_URL || "https://api.sim0nek.com";
  return raw.replace(/\/+$/, "");
}

export function getBackendWsBaseUrl(): string {
  const httpUrl = getBackendBaseUrl();
  if (httpUrl.startsWith("https://")) return httpUrl.replace(/^https:\/\//, "wss://");
  if (httpUrl.startsWith("http://")) return httpUrl.replace(/^http:\/\//, "ws://");
  return httpUrl;
}

export async function proxyAgentJson<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const secret = process.env.BACKEND_API_SECRET;
  if (!secret) {
    throw new Error("BACKEND_API_SECRET is not configured on the server");
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${secret}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${getBackendBaseUrl()}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || `Backend responded with ${res.status}` };
  }

  return {
    ok: res.ok,
    status: res.status,
    data: data as T,
  };
}

export async function requirePanelSession(): Promise<NextResponse | null> {
  const authed = await isAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
