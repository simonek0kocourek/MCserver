"use client";

import { Cpu, HardDrive, MemoryStick, ShieldCheck } from "lucide-react";
import type { SystemTelemetry } from "@/lib/types";

function formatGib(mb: number): string {
  return `${(mb / 1024).toFixed(1)} GiB`;
}

export default function TelemetryStrip({
  system,
  agentError,
}: {
  system: SystemTelemetry | null;
  agentError: string | null;
}) {
  if (agentError && !system) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-300">
        Unable to reach Oracle backend agent: {agentError}
      </div>
    );
  }

  if (!system) {
    return (
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-20 animate-pulse rounded-xl border border-[#232A38] bg-[#12161D]"
          />
        ))}
      </div>
    );
  }

  const { memory, cpu, disk } = system;
  const total = Math.max(1, memory.totalRamMb);
  const activePct = Math.min(100, (memory.activeAllocatedRamMb / total) * 100);
  const freeSafePct = Math.min(
    100 - activePct,
    (memory.remainingAllocatableRamMb / total) * 100
  );
  const reservedPct = Math.max(0, 100 - activePct - freeSafePct);

  const hostMemPct = Math.round((memory.usedHostRamMb / total) * 100);

  return (
    <section className="rounded-xl border border-[#232A38] bg-[#12161D] p-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
        {/* CPU */}
        <div className="flex items-center gap-3 lg:col-span-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#232A38] bg-[#181D27] text-sky-400">
            <Cpu className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                CPU ({cpu.cores} vCPU ARM64)
              </span>
            </div>
            <div className="font-mono text-base font-semibold tabular-nums text-zinc-100">
              {cpu.usagePercent.toFixed(1)}%{" "}
              <span className="text-xs font-normal text-zinc-500">
                load {cpu.loadAvg[0]?.toFixed(2) ?? "0.00"}
              </span>
            </div>
          </div>
        </div>

        {/* Disk */}
        <div className="flex items-center gap-3 lg:col-span-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#232A38] bg-[#181D27] text-emerald-400">
            <HardDrive className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              NVMe / Block Storage
            </span>
            <div className="font-mono text-base font-semibold tabular-nums text-zinc-100">
              {disk.usedGb.toFixed(1)} / {disk.totalGb.toFixed(1)} GB{" "}
              <span className="text-xs font-normal text-zinc-500">
                ({disk.freeGb.toFixed(1)} GB free)
              </span>
            </div>
          </div>
        </div>

        {/* RAM Safety Guardrail */}
        <div className="lg:col-span-6">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-mono uppercase tracking-wider text-zinc-300">
              <MemoryStick className="h-3.5 w-3.5 text-amber-400" />
              <span>RAM Guardrail</span>
              <span className="text-zinc-500">
                ({formatGib(memory.totalRamMb)} usable / 24 GB VM)
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-[11px]">
              <span className="text-amber-400">
                Active Heap: {formatGib(memory.activeAllocatedRamMb)} /{" "}
                {formatGib(memory.maxAllocatableRamMb)}
              </span>
              <span className="hidden items-center gap-1 text-zinc-400 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                {formatGib(memory.reservedRamMb)} OS Reserve
              </span>
            </div>
          </div>

          <div className="flex h-3 w-full overflow-hidden rounded-full border border-[#232A38] bg-[#0B0D11]">
            {activePct > 0 && (
              <div
                style={{ width: `${activePct}%` }}
                className="h-full bg-amber-500 transition-all duration-300"
                title={`Active Minecraft Heap: ${memory.activeAllocatedRamMb} MB`}
              />
            )}
            {freeSafePct > 0 && (
              <div
                style={{ width: `${freeSafePct}%` }}
                className="h-full bg-emerald-500/25 transition-all duration-300"
                title={`Safe Allocatable Headroom: ${memory.remainingAllocatableRamMb} MB`}
              />
            )}
            <div
              style={{
                width: `${reservedPct}%`,
                backgroundImage:
                  "repeating-linear-gradient(-45deg, rgba(100,116,139,0.35), rgba(100,116,139,0.35) 4px, rgba(15,23,42,0.7) 4px, rgba(15,23,42,0.7) 8px)",
              }}
              className="h-full border-l border-zinc-700"
              title={`Locked Linux + Caddy + Agent Safety Reserve: ${memory.reservedRamMb} MB`}
            />
          </div>

          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-zinc-500">
            <span>
              Host OS Actual Usage: {formatGib(memory.usedHostRamMb)} ({hostMemPct}%)
            </span>
            <span>
              Available to Start:{" "}
              <strong className="text-emerald-400">
                {formatGib(memory.remainingAllocatableRamMb)}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
