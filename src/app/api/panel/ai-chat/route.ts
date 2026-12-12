import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";
import type { McServer } from "@/lib/types";

interface IncomingImage {
  mimeType: string;
  dataUrl: string;
}

interface IncomingMessage {
  role: "user" | "assistant";
  text: string;
  images?: IncomingImage[];
}

interface CrashContextLite {
  server?: McServer;
  recentLogs?: string[];
}

function buildSystemPrompt(serverCtx: CrashContextLite | null): string {
  const base =
    "You are Gemini Hydrogen, a concise, practical Minecraft server & modding assistant embedded inside the play.sim0nek.com Oracle ARM64 control panel. Give clear, direct answers and troubleshooting steps. When the user shares a screenshot or image, analyze it carefully.";
  if (!serverCtx?.server) return base;
  const s = serverCtx.server;
  const logsTail = (serverCtx.recentLogs || []).slice(-35).join("\n");
  return `${base}

Current selected server context:
- Name: ${s.name}
- Software: ${s.software} ${s.mcVersion} (Loader: ${s.loaderVersion || "default"})
- Status: ${s.status} | Port: ${s.port} | RAM: ${(s.ramMb / 1024).toFixed(1)} GB
- Players online (${s.playerCount}): ${(s.players || []).join(", ") || "none"}
${logsTail ? `\nRecent console tail:\n${logsTail}` : ""}`;
}

async function callGatewayMultimodal(
  systemPrompt: string,
  messages: IncomingMessage[]
): Promise<{ reply: string; model: string } | null> {
  const token =
    process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || "";
  if (!token) return null;

  const candidates = [
    process.env.AI_GATEWAY_MODEL || "google/gemini-2.5-pro",
    "google/gemini-2.5-flash",
  ];

  const apiMessages = [
    { role: "system", content: systemPrompt },
    ...messages.slice(-14).map((m) => {
      if (m.role === "user" && m.images && m.images.length > 0) {
        const parts: unknown[] = [];
        if (m.text.trim()) {
          parts.push({ type: "text", text: m.text });
        }
        for (const img of m.images.slice(0, 4)) {
          if (img.dataUrl?.startsWith("data:image/")) {
            parts.push({
              type: "image_url",
              image_url: { url: img.dataUrl },
            });
          }
        }
        return { role: "user", content: parts };
      }
      return { role: m.role, content: m.text };
    }),
  ];

  for (const model of candidates) {
    try {
      const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          messages: apiMessages,
        }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const reply = data?.choices?.[0]?.message?.content?.trim();
      if (reply) return { reply, model };
    } catch {
      continue;
    }
  }
  return null;
}

async function callDirectGeminiMultimodal(
  systemPrompt: string,
  messages: IncomingMessage[]
): Promise<{ reply: string; model: string } | null> {
  const apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey) return null;

  const candidates = ["gemini-2.5-pro", "gemini-2.5-flash"];
  const contents = messages.slice(-14).map((m) => {
    const parts: unknown[] = [];
    if (m.text.trim()) parts.push({ text: m.text });
    for (const img of (m.images || []).slice(0, 4)) {
      const match = img.dataUrl?.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        parts.push({
          inline_data: {
            mime_type: match[1],
            data: match[2],
          },
        });
      }
    }
    return {
      role: m.role === "assistant" ? "model" : "user",
      parts,
    };
  });

  for (const model of candidates) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            generationConfig: { temperature: 0.3 },
            contents,
          }),
        }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const reply = data?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim();
      if (reply) return { reply, model: `google/${model}` };
    } catch {
      continue;
    }
  }
  return null;
}

export async function POST(request: Request) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  try {
    const body = (await request.json()) as {
      serverId?: string;
      messages?: IncomingMessage[];
    };
    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (messages.length === 0) {
      return NextResponse.json({ error: "No messages provided" }, { status: 400 });
    }

    let serverCtx: CrashContextLite | null = null;
    if (body.serverId) {
      try {
        const res = await proxyAgentJson<CrashContextLite>(
          `/api/servers/${encodeURIComponent(body.serverId)}/crash-context`
        );
        if (res.ok) serverCtx = res.data;
      } catch {
        // Proceed without server context
      }
    }

    const systemPrompt = buildSystemPrompt(serverCtx);
    const result =
      (await callGatewayMultimodal(systemPrompt, messages)) ||
      (await callDirectGeminiMultimodal(systemPrompt, messages));

    if (!result) {
      return NextResponse.json(
        {
          error:
            "Gemini API is not configured. Add AI_GATEWAY_API_KEY or GEMINI_API_KEY in Vercel environment variables.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "AI chat request failed" },
      { status: 500 }
    );
  }
}
