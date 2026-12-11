"use client";

import { Cpu, Database, Folder } from "lucide-react";
import CountUp from "@/components/reactbits/CountUp";
import GlassSurface from "@/components/reactbits/GlassSurface";
import GlowProgressBar from "@/components/reactbits/GlowProgressBar";
import type { McServer, SystemTelemetry } from "@/lib/types";

const LIQUID_CARD_PROPS = {
  width: "100%" as const,
  height: 132,
  borderRadius: 24,
  borderWidth: 0.07,
  blur: 11,
  brightness: 50,
  opacity: 0.93,
  displace: 0.5,
  distortionScale: -180,
  redOffset: 0,
  greenOffset: 10,
  blueOffset: 20,
  backgroundOpacity: 0.1,
  saturation: 1,
  renderer: "auto" as const,
};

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
        <div className="mc-panel-glass h-[132px] animate-pulse rounded-3xl" />
        <div className="mc-panel-glass h-[132px] animate-pulse rounded-3xl" />
        <div className="mc-panel-glass h-[132px] animate-pulse rounded-3xl" />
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
      <GlassSurface {...LIQUID_CARD_PROPS}>
        <div className="flex h-full w-full flex-col justify-between">
          <div className="flex items-start justify-between px-5 pt-5 pb-2">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)]">
                  <CountUp to={cpuPct} decimals={2} suffix="%" />
                </span>
                <span className="font-mono text-xs text-[#CBD5E1]">/ 100%</span>
              </div>
              <div className="mt-2 text-sm font-medium text-[#E2E8F0] drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
                CPU usage{" "}
                <span className="font-mono text-xs text-[#B4C0D0]">
                  &middot; {cpu.cores} vCPU (load {cpu.loadAvg[0]?.toFixed(2) ?? "0.00"})
                </span>
              </div>
            </div>
            <Cpu className="h-6 w-6 shrink-0 text-[#CBD5E1]" />
          </div>
          <GlowProgressBar percent={cpuPct} />
        </div>
      </GlassSurface>

      {/* Card 2: Memory allocation */}
      <GlassSurface {...LIQUID_CARD_PROPS}>
        <div className="flex h-full w-full flex-col justify-between">
          <div className="flex items-start justify-between px-5 pt-5 pb-2">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)]">
                  <CountUp to={activeGib} decimals={1} suffix=" GiB" />
                </span>
                <span className="font-mono text-xs text-[#CBD5E1]">
                  / {maxSafeGib.toFixed(1)} GiB cap
                </span>
              </div>
              <div className="mt-2 text-sm font-medium text-[#E2E8F0] drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
                Memory{" "}
                <span className="font-mono text-xs text-[#B4C0D0]">
                  &middot; OS {hostUsedGib.toFixed(1)} GiB ({(memory.reservedRamMb / 1024).toFixed(0)} GiB reserve)
                </span>
              </div>
            </div>
            <Database className="h-6 w-6 shrink-0 text-[#CBD5E1]" />
          </div>
          <GlowProgressBar percent={activeServer ? memPct : 0} />
        </div>
      </GlassSurface>

      {/* Card 3: Storage usage */}
      <GlassSurface {...LIQUID_CARD_PROPS}>
        <div className="flex h-full w-full flex-col justify-between">
          <div className="flex items-start justify-between px-5 pt-5 pb-2">
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <span className="font-display text-3xl font-bold tracking-tight tabular-nums text-white drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)]">
                  <CountUp to={disk.usedGb} decimals={1} suffix=" GB" />
                </span>
                <span className="font-mono text-xs text-[#CBD5E1]">
                  / {disk.totalGb.toFixed(1)} GB
                </span>
              </div>
              <div className="mt-2 text-sm font-medium text-[#E2E8F0] drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
                Storage usage{" "}
                <span className="font-mono text-xs text-[#B4C0D0]">
                  &middot; {disk.freeGb.toFixed(1)} GB free
                </span>
              </div>
            </div>
            <Folder className="h-6 w-6 shrink-0 text-[#CBD5E1]" />
          </div>
          <GlowProgressBar percent={diskPct} />
        </div>
      </GlassSurface>
    </section>
  );
}
