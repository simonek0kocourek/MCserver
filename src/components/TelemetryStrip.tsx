"use client";

import { useEffect, useId, useState } from "react";
import { Cpu, HardDrive, MemoryStick, ShieldCheck } from "lucide-react";
import CountUp from "@/components/reactbits/CountUp";
import SpotlightCard from "@/components/reactbits/SpotlightCard";
import type { SystemTelemetry } from "@/lib/types";

function Sparkline({
  values,
  color = "#1BD96A",
}: {
  values: number[];
  color?: string;
}) {
  const gradId = useId();
  const safe = values.length >= 2 ? values : [0, 0];
  const width = 160;
  const height = 34;

  const pts = safe.map((v, idx) => {
    const x = (idx / (safe.length - 1)) * width;
    const clamped = Math.max(2, Math.min(98, v));
    const y = height - (clamped / 100) * (height - 6) - 3;
    return [x, y] as const;
  });

  const linePath = pts
    .map(([x, y], idx) => `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-8 w-full overflow-visible"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function TelemetryStrip({
  system,
  agentError,
}: {
  system: SystemTelemetry | null;
  agentError: string | null;
}) {
  const [cpuHistory, setCpuHistory] = useState<number[]>([]);

  useEffect(() => {
    if (!system) return;
    setCpuHistory((prev) => [...prev, system.cpu.usagePercent].slice(-20));
  }, [system?.cpu.usagePercent, system]);

  if (agentError && !system) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-950/20 px-4 py-3 text-sm text-red-300">
        Unable to reach Oracle backend agent: {agentError}
      </div>
    );
  }

  if (!system) {
    return (
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
        <div className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-[#22252B] md:col-span-3" />
        <div className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-[#22252B] md:col-span-3" />
        <div className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-[#22252B] md:col-span-6" />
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
    <section className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
      {/* CPU Card + Live Sparkline */}
      <SpotlightCard
        className="p-4 md:col-span-3"
        spotlightColor="rgba(56, 189, 248, 0.14)"
      >
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
            <Cpu className="h-3.5 w-3.5 text-sky-400" />
            CPU ({cpu.cores} vCPU)
          </span>
          <span className="font-mono text-[11px] text-zinc-500">
            load {cpu.loadAvg[0]?.toFixed(2) ?? "0.00"}
          </span>
        </div>

        <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-white">
          <CountUp to={cpu.usagePercent} decimals={1} suffix="%" />
        </div>

        <div className="mt-1">
          <Sparkline values={cpuHistory} color="#38BDF8" />
        </div>
      </SpotlightCard>

      {/* Storage Card */}
      <SpotlightCard
        className="flex flex-col justify-between p-4 md:col-span-3"
        spotlightColor="rgba(27, 217, 106, 0.14)"
      >
        <div>
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              <HardDrive className="h-3.5 w-3.5 text-[#1BD96A]" />
              Storage
            </span>
            <span className="font-mono text-[11px] text-zinc-500">
              {disk.usedPercent.toFixed(0)}% used
            </span>
          </div>

          <div className="mt-1.5 font-display text-2xl font-bold tabular-nums text-white">
            <CountUp to={disk.usedGb} decimals={1} />{" "}
            <span className="text-sm font-medium text-zinc-400">
              / {disk.totalGb.toFixed(1)} GB
            </span>
          </div>
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#111317]">
            <div
              style={{ width: `${Math.min(100, disk.usedPercent)}%` }}
              className="h-full rounded-full bg-[#1BD96A] transition-all duration-500"
            />
          </div>
          <div className="font-mono text-[11px] text-zinc-500">
            <strong className="text-zinc-300">{disk.freeGb.toFixed(1)} GB</strong>{" "}
            available
          </div>
        </div>
      </SpotlightCard>

      {/* RAM Guardrail Card */}
      <SpotlightCard
        className="flex flex-col justify-between p-4 md:col-span-6"
        spotlightColor="rgba(27, 217, 106, 0.16)"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MemoryStick className="h-4 w-4 text-[#1BD96A]" />
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-300">
              RAM Guardrail
            </span>
            <span className="rounded-full bg-[#111317] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
              {(memory.totalRamMb / 1024).toFixed(1)} GiB / 24 GB VM
            </span>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full border border-[#1BD96A]/25 bg-[#1BD96A]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#6EE7A8]">
            <ShieldCheck className="h-3 w-3" />
            {(memory.reservedRamMb / 1024).toFixed(1)} GiB OS Reserve
          </span>
        </div>

        <div className="mt-2 flex items-baseline justify-between gap-4">
          <div className="font-display text-2xl font-bold tabular-nums text-white">
            <CountUp
              to={memory.activeAllocatedRamMb / 1024}
              decimals={1}
              suffix=" GiB"
            />{" "}
            <span className="text-sm font-medium text-zinc-400">
              / {(memory.maxAllocatableRamMb / 1024).toFixed(1)} GiB max heap
            </span>
          </div>
          <span className="font-mono text-xs text-zinc-400">
            Free:{" "}
            <strong className="text-[#1BD96A]">
              {(memory.remainingAllocatableRamMb / 1024).toFixed(1)} GiB
            </strong>
          </span>
        </div>

        <div className="mt-3 space-y-1.5">
          <div className="flex h-3 w-full overflow-hidden rounded-full border border-white/[0.06] bg-[#111317]">
            {activePct > 0 && (
              <div
                style={{ width: `${activePct}%` }}
                className="h-full bg-[#1BD96A] transition-all duration-300"
                title={`Active MC Heap: ${memory.activeAllocatedRamMb} MB`}
              />
            )}
            {freeSafePct > 0 && (
              <div
                style={{ width: `${freeSafePct}%` }}
                className="h-full bg-[#1BD96A]/20 transition-all duration-300"
                title={`Safe Headroom: ${memory.remainingAllocatableRamMb} MB`}
              />
            )}
            <div
              style={{
                width: `${reservedPct}%`,
                backgroundImage:
                  "repeating-linear-gradient(-45deg, rgba(148,163,184,0.28), rgba(148,163,184,0.28) 4px, rgba(17,19,23,0.9) 4px, rgba(17,19,23,0.9) 8px)",
              }}
              className="h-full border-l border-white/10"
              title={`Locked OS Reserve: ${memory.reservedRamMb} MB`}
            />
          </div>

          <div className="flex justify-between font-mono text-[11px] text-zinc-500">
            <span>
              Host OS live usage: {(memory.usedHostRamMb / 1024).toFixed(1)} GiB (
              {hostMemPct}%)
            </span>
            <span>ARM64 Aikar G1GC</span>
          </div>
        </div>
      </SpotlightCard>
    </section>
  );
}
