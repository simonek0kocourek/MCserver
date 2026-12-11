import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "mc_panel_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getAdminPassword(): string {
  return process.env.ADMIN_PASSWORD || "";
}

function getBackendSecret(): string {
  return process.env.BACKEND_API_SECRET || "";
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

async function sha256Text(input: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return new Uint8Array(digest);
}

async function hmacSha256Base64Url(secret: string | Uint8Array, message: string): Promise<string> {
  const rawKey = typeof secret === "string" ? new TextEncoder().encode(secret) : new Uint8Array(secret);
  const key = await crypto.subtle.importKey(
    "raw",
    rawKey,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return toBase64Url(new Uint8Array(sig));
}

async function getSessionSigningKey(): Promise<Uint8Array> {
  const material = `${getBackendSecret()}:${getAdminPassword()}`;
  return sha256Text(material);
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = getAdminPassword();
  if (!expected || !candidate) return false;
  return timingSafeEqualString(candidate, expected);
}

export async function createSessionToken(): Promise<string> {
  const payload = {
    role: "admin",
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await getSessionSigningKey();
  const sigB64 = await hmacSha256Base64Url(key, payloadB64);
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token || !getAdminPassword() || !getBackendSecret()) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  try {
    const key = await getSessionSigningKey();
    const expectedSig = await hmacSha256Base64Url(key, payloadB64);
    if (!timingSafeEqualString(sigB64, expectedSig)) return false;

    const json = new TextDecoder().decode(fromBase64Url(payloadB64));
    const payload = JSON.parse(json) as { role?: string; exp?: number };
    return payload.role === "admin" && typeof payload.exp === "number" && payload.exp > Date.now();
  } catch {
    return false;
  }
}

export async function isAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function createWsConsoleToken(serverId: string): Promise<{
  token: string;
  expiresAt: number;
}> {
  const secret = getBackendSecret();
  if (!secret) {
    throw new Error("BACKEND_API_SECRET is not configured");
  }
  const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
  const payload = {
    sub: "ws-console",
    serverId,
    exp: expiresAt,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigB64 = await hmacSha256Base64Url(secret, payloadB64);
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt,
  };
}

export async function createRestUploadToken(): Promise<{
  token: string;
  expiresAt: number;
}> {
  const secret = getBackendSecret();
  if (!secret) {
    throw new Error("BACKEND_API_SECRET is not configured");
  }
  const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes
  const payload = {
    sub: "rest-api",
    exp: expiresAt,
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigB64 = await hmacSha256Base64Url(secret, payloadB64);
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt,
  };
}
