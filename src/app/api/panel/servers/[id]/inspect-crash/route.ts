import { NextResponse } from "next/server";
import { proxyAgentJson, requirePanelSession } from "@/lib/agent";
import type {
  CrashAutoFix,
  CrashDiagnosis,
  InstalledModItem,
  McServer,
  SystemTelemetry,
} from "@/lib/types";

interface CrashContextResponse {
  server: McServer;
  recentLogs: string[];
  crashReportName: string | null;
  latestCrashReport: string | null;
  installedMods: {
    supported: boolean;
    folder: string | null;
    items: InstalledModItem[];
  };
  system: SystemTelemetry;
}

function buildDeterministicFallback(ctx: CrashContextResponse): CrashDiagnosis {
  const combined = [
    ...(ctx.recentLogs || []),
    ctx.latestCrashReport || "",
    ctx.server.installError || "",
  ].join("\n");

  const installedNames = (ctx.installedMods?.items || []).map((m) => m.fileName);

  if (/OutOfMemoryError|Java heap space/i.test(combined)) {
    const nextRam = Math.min(
      ctx.system.memory.maxAllocatableRamMb,
      ctx.server.ramMb + 2048
    );
    return {
      summary: "Server ran out of JVM heap memory (OutOfMemoryError).",
      severity: "critical",
      cause: `Allocated heap (${(ctx.server.ramMb / 1024).toFixed(1)} GiB) was exhausted during world/mod loading.`,
      steps: [
        `Increase JVM heap RAM to ${(nextRam / 1024).toFixed(1)} GiB (within the 24 GB VM safety cap).`,
        "Start the server and monitor memory usage.",
      ],
      autoFixes:
        nextRam > ctx.server.ramMb
          ? [
              {
                id: "increase-ram",
                label: `Increase RAM to ${(nextRam / 1024).toFixed(1)} GB`,
                description: `Updates heap allocation from ${ctx.server.ramMb} MB to ${nextRam} MB.`,
                action: "increase_ram",
                target: "ramMb",
                value: String(nextRam),
              },
            ]
          : [],
    };
  }

  if (/FAILED TO BIND TO PORT|Address already in use/i.test(combined)) {
    return {
      summary: `Port ${ctx.server.port} is already bound by another process.`,
      severity: "critical",
      cause: "Another Minecraft process or service is already listening on the same port.",
      steps: [
        "Stop or Force Kill any stale instance using the same port.",
        "Retry starting this server.",
      ],
      autoFixes: [],
    };
  }

  // Client-only mod crash detection
  const clientModHit = installedNames.find((fn) =>
    /sodium|iris|oculus|modmenu|rei|roughlyenoughitems|jade|xaero|minimap|replaymod|essential|entityculling|ferritecore|immediatelyfast|distanthorizons/i.test(
      fn
    ) && /invalid environment|client-side|NoClassDefFoundError.*client|Cannot load class.*net\.minecraft\.client/i.test(combined)
  );
  if (clientModHit) {
    return {
      summary: `Client-only mod (${clientModHit}) crashed the dedicated server.`,
      severity: "critical",
      cause: `${clientModHit} tried to load Minecraft client rendering classes on a headless dedicated server.`,
      steps: [
        `Disable ${clientModHit} (renames it to ${clientModHit}.disabled).`,
        "Restart the server.",
      ],
      autoFixes: [
        {
          id: "disable-client-mod",
          label: `Disable ${clientModHit}`,
          description: `Safely disables ${clientModHit} so the server can boot.`,
          action: "disable_mod",
          target: clientModHit,
        },
      ],
    };
  }

  // Missing dependency detection (Fabric / NeoForge)
  const missingDepMatch = combined.match(
    /(?:requires|missing mod|Mod ID)\s+['"]?([a-z0-9_-]{3,40})['"]?/i
  );
  if (missingDepMatch && ctx.server.software !== "vanilla") {
    const depSlug = missingDepMatch[1];
    return {
      summary: `Missing required dependency: ${depSlug}.`,
      severity: "critical",
      cause: `One or more installed mods require "${depSlug}" which is missing from /${ctx.installedMods?.folder || "mods"}.`,
      steps: [
        `Install "${depSlug}" from Modrinth for ${ctx.server.software} ${ctx.server.mcVersion}.`,
        "Start the server again.",
      ],
      autoFixes: [
        {
          id: "install-dep",
          label: `Install "${depSlug}" from Modrinth`,
          description: `Searches Modrinth for "${depSlug}" matching ${ctx.server.software} ${ctx.server.mcVersion} and installs it.`,
          action: "install_mod",
          target: depSlug,
        },
      ],
    };
  }

  return {
    summary: "Server exited unexpectedly during startup or runtime.",
    severity: "warning",
    cause:
      ctx.server.installError ||
      "Review the tail of latest.log or the crash report for the failing mod or plugin stack trace.",
    steps: [
      "Inspect the most recent ERROR/Exception lines in Console.",
      "Disable recently added mods or plugins and restart.",
    ],
    autoFixes: [],
  };
}

function sanitizeDiagnosis(
  raw: Partial<CrashDiagnosis>,
  ctx: CrashContextResponse
): CrashDiagnosis {
  const installedSet = new Set(
    (ctx.installedMods?.items || []).map((m) => m.fileName)
  );
  const maxRam = ctx.system.memory.maxAllocatableRamMb;
  const safeFixes: CrashAutoFix[] = [];

  for (const fix of Array.isArray(raw.autoFixes) ? raw.autoFixes : []) {
    if (!fix || !fix.action || !fix.target) continue;
    if (
      (fix.action === "disable_mod" || fix.action === "delete_mod") &&
      !installedSet.has(fix.target)
    ) {
      continue;
    }
    if (fix.action === "increase_ram") {
      const val = Number(fix.value || fix.target);
      if (!Number.isFinite(val) || val < 2048 || val > maxRam) continue;
    }
    safeFixes.push({
      id: String(fix.id || `${fix.action}-${safeFixes.length}`),
      label: String(fix.label || fix.action).slice(0, 80),
      description: String(fix.description || "").slice(0, 200),
      action: fix.action,
      target: String(fix.target),
      value: fix.value !== undefined ? String(fix.value) : undefined,
    });
  }

  return {
    summary: String(raw.summary || "Crash analysis completed."),
    severity:
      raw.severity === "warning" || raw.severity === "info"
        ? raw.severity
        : "critical",
    cause: String(raw.cause || "See logs for details."),
    steps: Array.isArray(raw.steps) ? raw.steps.map(String).slice(0, 6) : [],
    autoFixes: safeFixes.slice(0, 5),
  };
}

async function callGeminiViaGateway(prompt: string): Promise<{
  text: string;
  model: string;
} | null> {
  const token =
    process.env.AI_GATEWAY_API_KEY || process.env.VERCEL_OIDC_TOKEN || "";
  if (!token) return null;

  const candidates = [
    process.env.AI_GATEWAY_MODEL || "google/gemini-3.5-flash",
    "google/gemini-2.5-flash",
  ];

  for (const model of candidates) {
    const res = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are a senior Minecraft server engineer. Diagnose server crashes concisely and return valid JSON only.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!res.ok) continue;
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = data?.choices?.[0]?.message?.content;
    if (text) return { text, model };
  }
  return null;
}

async function callGeminiDirect(prompt: string): Promise<{
  text: string;
  model: string;
} | null> {
  const apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey) return null;

  const model = "gemini-2.5-flash";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
        contents: [{ parts: [{ text: prompt }] }],
      }),
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return text ? { text, model: `google/${model}` } : null;
}

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = await requirePanelSession();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  const ctxRes = await proxyAgentJson<CrashContextResponse>(
    `/api/servers/${encodeURIComponent(id)}/crash-context`
  );
  if (!ctxRes.ok) {
    return NextResponse.json(ctxRes.data, { status: ctxRes.status });
  }

  const ctx = ctxRes.data;
  const installedList = (ctx.installedMods?.items || [])
    .map((m) => `${m.fileName} (${m.enabled ? "enabled" : "disabled"})`)
    .join(", ");

  const prompt = `Analyze this crashed Minecraft server and return ONLY a JSON object matching:
{
  "summary": "1 sentence explaining why it crashed",
  "severity": "critical" | "warning" | "info",
  "cause": "2-3 sentence root cause explanation",
  "steps": ["Actionable step 1", "Actionable step 2"],
  "autoFixes": [
    {
      "id": "unique-slug",
      "label": "Short button label (e.g. Disable sodium.jar)",
      "description": "What this fix does",
      "action": "disable_mod" | "delete_mod" | "install_mod" | "increase_ram" | "update_config" | "start_server",
      "target": "Exact installed fileName for disable_mod/delete_mod, Modrinth search slug/name for install_mod, server.properties key for update_config, or ramMb for increase_ram",
      "value": "New value for increase_ram (integer MB <= ${ctx.system.memory.maxAllocatableRamMb}) or update_config"
    }
  ]
}

Server Metadata:
- Name: ${ctx.server.name}
- Software: ${ctx.server.software} ${ctx.server.mcVersion} (Loader: ${ctx.server.loaderVersion || "default"})
- Allocated RAM: ${ctx.server.ramMb} MB (Max Safe Cap: ${ctx.system.memory.maxAllocatableRamMb} MB)
- Port: ${ctx.server.port}
- Install Error: ${ctx.server.installError || "none"}
- Installed Mods/Plugins: ${installedList || "none"}

Recent Console Logs (tail):
${(ctx.recentLogs || []).slice(-140).join("\n")}

Latest Crash Report (${ctx.crashReportName || "none"}):
${ctx.latestCrashReport || "No crash-report file generated."}`;

  try {
    const aiResult =
      (await callGeminiViaGateway(prompt)) || (await callGeminiDirect(prompt));

    if (aiResult?.text) {
      const cleaned = aiResult.text
        .replace(/^```json\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      const parsed = JSON.parse(cleaned) as Partial<CrashDiagnosis>;
      return NextResponse.json({
        diagnosis: sanitizeDiagnosis(parsed, ctx),
        modelUsed: aiResult.model,
        hasCrashReport: Boolean(ctx.latestCrashReport),
      });
    }
  } catch {
    // Fall back to deterministic analyzer
  }

  return NextResponse.json({
    diagnosis: buildDeterministicFallback(ctx),
    modelUsed: "local-crash-analyzer",
    hasCrashReport: Boolean(ctx.latestCrashReport),
  });
}
