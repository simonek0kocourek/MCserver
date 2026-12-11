"use client";

import { Cpu, Database, Folder } from "lucide-react";
import CountUp from "@/components/reactbits/CountUp";
import GlassSurface from "@/components/reactbits/GlassSurface";
import type { McServer, SystemTelemetry } from "@/lib/types";

export default function TelemetryStrip({
  system,
  activeServer,
  agentError,
}: {
  system: SystemTelemetry | null;
  activeServer: McServer | null;
  agentError: string | null;
}) {
  if (agentError && !system) {
    return (
      <div className="rounded-2xl bg-red-500/15 px-4 py-3 text-sm text-red-200">
        Unable to reach Oracle backend agent: {agentError}
      </div>
    );
  }

  if (!system) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rb-glass-surface h-32 animate-pulse rounded-2xl" />
        <div className="rb-glass-surface h-32 animate-pulse rounded-2xl" />
        <div className="rb-glass-surface h-32 animate-pulse rounded-2xl" />
      </div>
    );
  }

  const { memory, cpu, disk } = system;
  const cpuPct = Math.min(100, Math.max(0, cpu.usagePercent));
  const memPct =
    memory.totalRamMb > 0
      ? Math.min(100, (memory.activeAllocatedRamMb / memory.maxAllocatableRamMb) * 100)
      : 0;
  const diskPct = Math.min(100, Math.max(0, disk.usedPercent));

  const activeGib = memory.activeAllocatedRamMb / 1024;
  const maxSafeGib = memory.maxAllocatableRamMb / 1024;
  const hostUsedGib = memory.usedHostRamMb / 1024;

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {/* Card 1: CPU usage */}
      <GlassSurface className="relative p-5 pb-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-white">
                <CountUp to={cpuPct} decimals={2} suffix="%" />
              </span>
              <span className="font-mono text-xs text-zinc-400">/ 100%</span>
            </div>
            <div className="mt-1.5 text-sm font-medium text-zinc-400">
              CPU usage{" "}
              <span className="font-mono text-xs text-zinc-500">
                &middot; {cpu.cores} vCPU (load {cpu.loadAvg[0]?.toFixed(2) ?? "0.00"})
              </span>
            </div>
          </div>
          <Cpu className="h-6 w-6 text-zinc-400/80" />
        </div>

        {/* Glowing Modrinth bottom progress bar */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/[0.04]">
          <div
            style={{ width: `${Math.max(2, cpuPct)}%` }}
            className="relative h-full bg-[#1BD96A] transition-all duration-500"
          >
            <div className="absolute inset-x-0 -top-6 h-6 bg-gradient-to-t from-[#1BD96A]/25 to-transparent" />
          </div>
        </div>
      </GlassSurface>

      {/* Card 2: Memory usage */}
      <GlassSurface className="relative p-5 pb-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-white">
                <CountUp to={activeGib} decimals={1} suffix=" GiB" />
              </span>
              <span className="font-mono text-xs text-zinc-400">
                / {maxSafeGib.toFixed(1)} GiB cap
              </span>
            </div>
            <div className="mt-1.5 text-sm font-medium text-zinc-400">
              Memory{" "}
              <span className="font-mono text-xs text-zinc-500">
                &middot; OS {hostUsedGib.toFixed(1)} GiB ({(memory.reservedRamMb / 1024).toFixed(0)} GiB reserved)
              </span>
            </div>
          </div>
          <Database className="h-6 w-6 text-zinc-400/80" />
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/[0.04]">
          <div
            style={{ width: `${Math.max(activeServer ? 2 : 0, memPct)}%` }}
            className="relative h-full bg-[#1BD96A] transition-all duration-500"
          >
            <div className="absolute inset-x-0 -top-7 h-7 bg-gradient-to-t from-[#1BD96A]/30 to-transparent" />
          </div>
        </div>
      </GlassSurface>

      {/* Card 3: Storage usage */}
      <GlassSurface className="relative p-5 pb-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-white">
                <CountUp to={disk.usedGb} decimals={1} suffix=" GB" />
              </span>
              <span className="font-mono text-xs text-zinc-400">
                / {disk.totalGb.toFixed(1)} GB
              </span>
            </div>
            <div className="mt-1.5 text-sm font-medium text-zinc-400">
              Storage usage{" "}
              <span className="font-mono text-xs text-zinc-500">
                &middot; {disk.freeGb.toFixed(1)} GB free
              </span>
            </div>
          </div>
          <Folder className="h-6 w-6 text-zinc-400/80" />
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/[0.04]">
          <div
            style={{ width: `${Math.max(2, diskPct)}%` }}
            className="relative h-full bg-[#1BD96A] transition-all duration-500"
          >
            <div className="absolute inset-x-0 -top-6 h-6 bg-gradient-to-t from-[#1BD96A]/22 to-transparent" />
          </div>
        </div>
      </GlassSurface>
    </section>
  );
}
