"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import AnimatedContent from "@/components/reactbits/AnimatedContent";
import GlassSurface from "@/components/reactbits/GlassSurface";
import ShinyText from "@/components/reactbits/ShinyText";
import type { CrashAutoFix, CrashDiagnosis, McServer } from "@/lib/types";

export default function CrashInspectorModal({
  open,
  server,
  onClose,
  onApplied,
}: {
  open: boolean;
  server: McServer | null;
  onClose: () => void;
  onApplied: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<CrashDiagnosis | null>(null);
  const [modelUsed, setModelUsed] = useState<string>("");
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [fixLogs, setFixLogs] = useState<string[]>([]);

  const serverId = server?.id ?? null;

  useEffect(() => {
    if (!open || !serverId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDiagnosis(null);
    setAppliedIds(new Set());
    setFixLogs([]);

    fetch(`/api/panel/servers/${encodeURIComponent(serverId)}/inspect-crash`, {
      method: "POST",
    })
      .then(async (res) => {
        const data = (await res.json()) as {
          diagnosis?: CrashDiagnosis;
          modelUsed?: string;
          error?: string;
        };
        if (!res.ok || !data.diagnosis) {
          throw new Error(data.error || "Crash inspection failed");
        }
        if (cancelled) return;
        setDiagnosis(data.diagnosis);
        setModelUsed(data.modelUsed || "gemini");
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Crash inspection failed");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, serverId]);

  if (!open || !server) return null;

  async function runSingleFix(fix: CrashAutoFix): Promise<boolean> {
    if (!server) return false;
    setApplyingId(fix.id);
    setError(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/apply-fix`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: fix.action,
            target: fix.target,
            value: fix.value,
          }),
        }
      );
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to apply fix");
      setAppliedIds((prev) => new Set([...prev, fix.id]));
      if (data.message) {
        setFixLogs((prev) => [...prev, data.message!]);
      }
      onApplied();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply fix");
      return false;
    } finally {
      setApplyingId(null);
    }
  }

  async function runAllFixesAndStart() {
    if (!diagnosis || !server) return;
    for (const fix of diagnosis.autoFixes) {
      if (appliedIds.has(fix.id)) continue;
      const ok = await runSingleFix(fix);
      if (!ok) return;
    }
    const startOk = await runSingleFix({
      id: "auto-start-after-fix",
      label: "Start Server",
      description: "Starts server after applying fixes",
      action: "start_server",
      target: "server",
    });
    if (startOk) {
      onApplied();
      onClose();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <AnimatedContent className="max-h-[90vh] w-full max-w-2xl">
        <GlassSurface interactive={false} className="max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#1BD96A]/30 bg-[#1BD96A]/10 text-[#1BD96A]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#6EE7A8]">
                Gemini Crash Inspector {modelUsed ? `· ${modelUsed}` : ""}
              </div>
              <h2 className="font-display text-lg font-bold text-white">
                {server.name}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-zinc-400 transition hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-[#1BD96A]" />
              <div className="font-display text-sm font-semibold">
                <ShinyText text="Inspecting console tail & crash reports with Gemini..." />
              </div>
            </div>
          ) : error && !diagnosis ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
              {error}
            </div>
          ) : diagnosis ? (
            <>
              <div className="rounded-2xl border border-red-500/25 bg-red-500/10 p-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
                  <div>
                    <h3 className="font-display text-sm font-bold text-white">
                      {diagnosis.summary}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                      {diagnosis.cause}
                    </p>
                  </div>
                </div>
              </div>

              {diagnosis.steps.length > 0 && (
                <div className="rounded-2xl border border-white/[0.06] bg-[#16181C] p-4">
                  <h4 className="mb-2.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    Recommended Steps
                  </h4>
                  <ol className="space-y-2 text-xs text-zinc-200">
                    {diagnosis.steps.map((step, i) => (
                      <li key={i} className="flex gap-2.5">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#22252B] font-mono text-[10px] font-bold text-[#1BD96A]">
                          {i + 1}
                        </span>
                        <span className="pt-0.5 leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {diagnosis.autoFixes.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="font-mono text-[11px] uppercase tracking-wider text-[#6EE7A8]">
                      1-Click Auto-Fixes
                    </h4>
                    <button
                      type="button"
                      disabled={applyingId !== null}
                      onClick={() => void runAllFixesAndStart()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1BD96A] px-3.5 py-1.5 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:opacity-50"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Fix &amp; Start Server
                    </button>
                  </div>

                  {diagnosis.autoFixes.map((fix) => {
                    const done = appliedIds.has(fix.id);
                    const busy = applyingId === fix.id;
                    return (
                      <div
                        key={fix.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#16181C] p-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-display text-xs font-bold text-white">
                            {fix.label}
                          </div>
                          <div className="mt-0.5 text-[11px] text-zinc-400">
                            {fix.description}
                          </div>
                        </div>
                        {done ? (
                          <span className="inline-flex items-center gap-1 rounded-xl border border-[#1BD96A]/30 bg-[#1BD96A]/10 px-3 py-1.5 font-mono text-xs text-[#6EE7A8]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Applied
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={applyingId !== null}
                            onClick={() => void runSingleFix(fix)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1BD96A]/40 bg-[#1BD96A]/15 px-3 py-1.5 font-display text-xs font-semibold text-[#6EE7A8] transition hover:bg-[#1BD96A]/25 disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Wrench className="h-3.5 w-3.5" />
                            )}
                            Apply Fix
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {fixLogs.length > 0 && (
                <div className="space-y-1 rounded-xl border border-[#1BD96A]/25 bg-[#1BD96A]/10 p-3 font-mono text-[11px] text-[#6EE7A8]">
                  {fixLogs.map((msg, idx) => (
                    <div key={idx}>&bull; {msg}</div>
                  ))}
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {error}
                </div>
              )}
            </>
          ) : null}
        </div>
        </GlassSurface>
      </AnimatedContent>
    </div>
  );
}
