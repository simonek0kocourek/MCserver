"use client";

import { Cpu, Database, Folder } from "lucide-react";
import CountUp from "@/components/reactbits/CountUp";
import GlassSurface from "@/components/reactbits/GlassSurface";
import GlowProgressBar from "@/components/reactbits/GlowProgressBar";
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
      <div className="rounded-2xl bg-red-500/20 px-4 py-3 text-sm text-red-100">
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
    memory.maxAllocatableRamMb > 0
      ? Math.min(100, (memory.activeAllocatedRamMb / memory.maxAllocatableRamMb) * 100)
      : 0;
  const diskPct = Math.min(100, Math.max(0, disk.usedPercent));

  const activeGib = memory.activeAllocatedRamMb / 1024;
  const maxSafeGib = memory.maxAllocatableRamMb / 1024;
  const hostUsedGib = memory.usedHostRamMb / 1024;

  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {/* Card 1: CPU usage */}
      <GlassSurface backgroundOpacity={0.76} className="flex flex-col justify-between">
        <div className="flex items-start justify-between px-5 pt-5 pb-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-white">
                <CountUp to={cpuPct} decimals={2} suffix="%" />
              </span>
              <span className="font-mono text-xs text-[#A3B0C2]">/ 100%</span>
            </div>
            <div className="mt-2 text-sm font-medium text-[#D5DCE6]">
              CPU usage{" "}
              <span className="font-mono text-xs text-[#9AA6B8]">
                &middot; {cpu.cores} vCPU (load {cpu.loadAvg[0]?.toFixed(2) ?? "0.00"})
              </span>
            </div>
          </div>
          <Cpu className="h-6 w-6 shrink-0 text-[#9AA6B8]" />
        </div>
        <GlowProgressBar percent={cpuPct} />
      </GlassSurface>

      {/* Card 2: Memory allocation */}
      <GlassSurface backgroundOpacity={0.76} className="flex flex-col justify-between">
        <div className="flex items-start justify-between px-5 pt-5 pb-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-white">
                <CountUp to={activeGib} decimals={1} suffix=" GiB" />
              </span>
              <span className="font-mono text-xs text-[#A3B0C2]">
                / {maxSafeGib.toFixed(1)} GiB cap
              </span>
            </div>
            <div className="mt-2 text-sm font-medium text-[#D5DCE6]">
              Memory{" "}
              <span className="font-mono text-xs text-[#9AA6B8]">
                &middot; OS {hostUsedGib.toFixed(1)} GiB ({(memory.reservedRamMb / 1024).toFixed(0)} GiB reserve)
              </span>
            </div>
          </div>
          <Database className="h-6 w-6 shrink-0 text-[#9AA6B8]" />
        </div>
        <GlowProgressBar percent={activeServer ? memPct : 0} />
      </GlassSurface>

      {/* Card 3: Storage usage */}
      <GlassSurface backgroundOpacity={0.76} className="flex flex-col justify-between">
        <div className="flex items-start justify-between px-5 pt-5 pb-2">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-white">
                <CountUp to={disk.usedGb} decimals={1} suffix=" GB" />
              </span>
              <span className="font-mono text-xs text-[#A3B0C2]">
                / {disk.totalGb.toFixed(1)} GB
              </span>
            </div>
            <div className="mt-2 text-sm font-medium text-[#D5DCE6]">
              Storage usage{" "}
              <span className="font-mono text-xs text-[#9AA6B8]">
                &middot; {disk.freeGb.toFixed(1)} GB free
              </span>
            </div>
          </div>
          <Folder className="h-6 w-6 shrink-0 text-[#9AA6B8]" />
        </div>
        <GlowProgressBar percent={diskPct} />
      </GlassSurface>
    </section>
  );
}
