import { NextResponse } from "next/server";
import { getBackendBaseUrl, proxyAgentJson } from "@/lib/agent";
import type { McServer } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await proxyAgentJson<{ servers?: McServer[] }>("/api/servers");
    if (!res.ok) {
      return NextResponse.json(
        {
          online: false,
          starting: false,
          status: "offline",
          name: "play.sim0nek.com",
          address: process.env.NEXT_PUBLIC_PLAY_DOMAIN || "play.sim0nek.com",
          players: [],
          playerCount: 0,
          mapUrl: `${getBackendBaseUrl()}/map/`,
          mapReady: false,
        },
        { status: 200 }
      );
    }

    const servers = res.data.servers || [];
    const primary =
      servers.find((s) => s.status === "running") ||
      servers.find((s) => s.status === "starting") ||
      servers.find((s) => s.port === 25565) ||
      servers[0] ||
      null;

    const mapUrl = `${getBackendBaseUrl()}/map/`;
    const isRunning = primary?.status === "running";
    const isStarting = primary?.status === "starting";

    let mapReady = false;
    if (isRunning) {
      try {
        const probe = await fetch(mapUrl, {
          method: "GET",
          cache: "no-store",
          signal: AbortSignal.timeout(2000),
        });
        mapReady = probe.ok;
      } catch {
        mapReady = false;
      }
    }

    const seed = process.env.NEXT_PUBLIC_WORLD_SEED || "6421885012968655639";
    const mcVer = primary?.mcVersion || "1.21.1";
    const biomeMapUrl = `https://mcseedmap.net/${encodeURIComponent(mcVer)}-Java/${encodeURIComponent(seed)}`;

    // Strictly expose ONLY public server status, online players, and live map URLs
    return NextResponse.json({
      online: isRunning,
      starting: isStarting,
      status: isRunning ? "online" : isStarting ? "starting" : "offline",
      name: primary?.name || "play.sim0nek.com",
      address: primary?.address || process.env.NEXT_PUBLIC_PLAY_DOMAIN || "play.sim0nek.com",
      players: isRunning ? primary?.players || [] : [],
      playerCount: isRunning ? (primary?.players || []).length : 0,
      mapUrl,
      biomeMapUrl,
      mapReady,
    });
  } catch {
    return NextResponse.json({
      online: false,
      starting: false,
      status: "offline",
      name: "play.sim0nek.com",
      address: process.env.NEXT_PUBLIC_PLAY_DOMAIN || "play.sim0nek.com",
      players: [],
      playerCount: 0,
      mapUrl: `${getBackendBaseUrl()}/map/`,
      mapReady: false,
    });
  }
}
