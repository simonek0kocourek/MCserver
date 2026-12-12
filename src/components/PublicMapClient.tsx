"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  RefreshCw,
  Users,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import GlassSurface from "@/components/reactbits/GlassSurface";

interface PublicMapStatus {
  online: boolean;
  starting: boolean;
  status: "online" | "starting" | "offline";
  name: string;
  address: string;
  players: string[];
  playerCount: number;
  mapUrl: string;
  biomeMapUrl?: string;
  mapReady: boolean;
}

export default function PublicMapClient({ isAdmin }: { isAdmin: boolean }) {
  const [data, setData] = useState<PublicMapStatus | null>(null);
  const [mapMode, setMapMode] = useState<"3d" | "biomes">("3d");
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/public/map-status", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as PublicMapStatus;
        setData(json);
      }
    } catch {
      // Keep last known status
    }
  }, []);

  useEffect(() => {
    void loadStatus();
    const timer = setInterval(() => {
      void loadStatus();
    }, 5000);
    return () => clearInterval(timer);
  }, [loadStatus]);

  async function handleCopy() {
    if (!data?.address) return;
    await navigator.clipboard.writeText(data.address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const status = data?.status || "offline";
  const dotClass =
    status === "online"
      ? "bg-[#1BD96A] shadow-[0_0_8px_#1BD96A]"
      : status === "starting"
        ? "bg-amber-400 animate-pulse"
        : "bg-zinc-500";
  const statusLabel =
    status === "online" ? "Online" : status === "starting" ? "Starting" : "Offline";

  return (
    <div className="rb-fade-up relative flex h-screen w-screen flex-col overflow-hidden bg-[#080A0D] text-[#ECF0F5]">
      {/* Lightweight CSS aurora glow so BlueMap's 3D WebGL gets 100% GPU with zero switch lag */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 55% at 85% 8%, rgba(27, 217, 106, 0.16), transparent 62%), radial-gradient(ellipse 65% 50% at 15% 88%, rgba(14, 165, 233, 0.12), transparent 60%), #080A0D",
        }}
      />

      {/* Top Floating Liquid Glass Header */}
      {!fullscreen && (
        <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            {isAdmin && (
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3.5 py-2 font-display text-xs font-semibold text-[#E2E8F0] transition hover:bg-white/[0.15] hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Panel
              </Link>
            )}

            <GlassSurface
              width="fit-content"
              height={46}
              borderRadius={38}
              borderWidth={0.07}
              blur={11}
              brightness={50}
              opacity={0.93}
              displace={0.5}
              distortionScale={-180}
              redOffset={0}
              greenOffset={10}
              blueOffset={20}
              backgroundOpacity={0.1}
              saturation={1}
              renderer="auto"
            >
              <div className="flex h-full items-center gap-3 px-4">
                <BrandLogo className="h-5 w-5 text-white" />
                <span className="font-display text-sm font-bold text-white">
                  {data?.name || "play.sim0nek.com"}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/35 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#E2E8F0]">
                  <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                  {statusLabel}
                </span>
                {data?.address && (
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    title="Copy server address"
                    className="hidden items-center gap-1.5 font-mono text-xs text-[#CBD5E1] transition hover:text-[#6EE7A8] sm:inline-flex"
                  >
                    <span>{data.address}</span>
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-[#1BD96A]" />
                    ) : (
                      <Copy className="h-3 w-3 opacity-75" />
                    )}
                  </button>
                )}
              </div>
            </GlassSurface>
          </div>

          <div className="flex items-center gap-2">
            {/* Explored 3D World vs Seed Biome Map Toggle */}
            <div className="inline-flex items-center rounded-full border border-white/[0.08] bg-[#0D1016]/85 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setMapMode("3d")}
                className={`rounded-full px-3 py-1 font-display text-xs font-semibold transition ${
                  mapMode === "3d"
                    ? "bg-[#1BD96A]/25 text-[#86EFAC]"
                    : "text-[#CBD5E1] hover:text-white"
                }`}
              >
                3D Explored
              </button>
              <button
                type="button"
                onClick={() => setMapMode("biomes")}
                className={`rounded-full px-3 py-1 font-display text-xs font-semibold transition ${
                  mapMode === "biomes"
                    ? "bg-[#1BD96A]/25 text-[#86EFAC]"
                    : "text-[#CBD5E1] hover:text-white"
                }`}
              >
                Biome Seed Map
              </button>
            </div>

            {(data?.mapReady || mapMode === "biomes") && (
              <>
                <button
                  type="button"
                  onClick={() => setIframeKey((k) => k + 1)}
                  title="Reload map"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-2 font-mono text-xs text-[#E2E8F0] transition hover:bg-white/[0.15] hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Refresh</span>
                </button>
                <a
                  href={mapMode === "biomes" ? data?.biomeMapUrl || data?.mapUrl : data?.mapUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Open map in new tab"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-2 font-mono text-xs text-[#E2E8F0] transition hover:bg-white/[0.15] hover:text-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setFullscreen(true)}
                  title="Fullscreen map"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1BD96A] px-3.5 py-2 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A]"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Fullscreen</span>
                </button>
              </>
            )}
          </div>
        </header>
      )}

      {/* Main Split: Live 3D Map + Read-Only Online Players Sidebar */}
      <div className="relative z-10 flex min-h-0 flex-1 gap-4 px-4 pb-4 lg:px-6 lg:pb-6">
        {/* Live Interactive Map */}
        <div
          className={`relative flex-1 overflow-hidden ${
            fullscreen
              ? "fixed inset-0 z-50 rounded-none bg-[#080A0D]"
              : "mc-panel-glass rounded-2xl"
          }`}
        >
          {fullscreen && (
            <button
              type="button"
              onClick={() => setFullscreen(false)}
              className="absolute right-4 top-4 z-50 inline-flex items-center gap-1.5 rounded-full bg-[#0D1016]/90 px-3.5 py-2 font-display text-xs font-semibold text-white shadow-lg backdrop-blur-md transition hover:bg-[#1BD96A] hover:text-[#09130D]"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Exit Fullscreen
            </button>
          )}

          {!data ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#1BD96A]" />
              <p className="font-mono text-xs text-[#CBD5E1]">
                Checking live server status...
              </p>
            </div>
          ) : mapMode === "biomes" && data.biomeMapUrl ? (
            <iframe
              key={`biomes-${iframeKey}`}
              src={data.biomeMapUrl}
              title={`${data.name} Seed Biome Map`}
              className="h-full w-full border-0 bg-[#0B0D12]"
              allowFullScreen
            />
          ) : data.online && data.mapReady ? (
            <iframe
              key={`3d-${iframeKey}`}
              src={data.mapUrl}
              title={`${data.name} Live 3D Map`}
              className="h-full w-full border-0 bg-[#0B0D12]"
              allowFullScreen
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/[0.06] text-[#1BD96A]">
                <MapIcon className="h-8 w-8" />
              </div>
              <h2 className="font-display text-xl font-bold text-white">
                {data.status === "offline"
                  ? "Server is Currently Offline"
                  : "Live Map is Initializing..."}
              </h2>
              <p className="mt-2 max-w-md text-sm text-[#CBD5E1]">
                {data.status === "offline"
                  ? "The live 3D world map and player tracker will appear automatically as soon as the server comes online."
                  : "BlueMap is starting its web server and rendering world chunks. This page will load automatically once ready."}
              </p>
              <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-white/[0.07] px-4 py-2 font-mono text-xs text-[#E2E8F0]">
                <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                {statusLabel} &middot; {data.address}
              </div>
            </div>
          )}
        </div>

        {/* Read-Only Online Players Sidebar (No Admin Controls) */}
        {!fullscreen && (
          <aside className="mc-panel-glass hidden w-64 shrink-0 flex-col rounded-2xl p-4 lg:flex">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#1BD96A]" />
                <span className="font-display text-sm font-bold text-white">
                  Online Players
                </span>
              </div>
              <span className="rounded-full bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs tabular-nums text-[#E2E8F0]">
                {data?.playerCount ?? 0}
              </span>
            </div>

            <div data-lenis-prevent className="mt-3 flex-1 space-y-2 overflow-y-auto">
              {!data?.online ? (
                <div className="rounded-xl bg-white/[0.03] px-3 py-8 text-center text-xs text-[#9AA6B8]">
                  Server offline
                </div>
              ) : data.players.length === 0 ? (
                <div className="rounded-xl bg-white/[0.03] px-3 py-8 text-center text-xs text-[#9AA6B8]">
                  No players online right now
                </div>
              ) : (
                data.players.map((player) => (
                  <div
                    key={player}
                    className="flex items-center gap-2.5 rounded-xl bg-white/[0.04] p-2.5"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`https://mc-heads.net/avatar/${encodeURIComponent(player)}/32`}
                      alt={player}
                      className="h-7 w-7 shrink-0 rounded-md bg-black/40"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-xs font-semibold text-white">
                        {player}
                      </div>
                      <div className="font-mono text-[10px] text-[#6EE7A8]">
                        Online
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
