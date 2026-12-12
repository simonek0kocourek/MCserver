"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Ban,
  Box,
  Camera,
  Check,
  Clock,
  Copy,
  Crown,
  FolderOpen,
  Gamepad2,
  Link2,
  Loader2,
  LogOut,
  Map as MapIcon,
  Menu,
  Package,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Skull,
  Sliders,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import ConfigTab from "@/components/ConfigTab";
import ConsoleTab from "@/components/ConsoleTab";
import CrashInspectorModal from "@/components/CrashInspectorModal";
import CreateServerModal from "@/components/CreateServerModal";
import GeminiStrandsWidget from "@/components/GeminiStrandsWidget";
import ModsTab from "@/components/ModsTab";
import ServerIdentityModal, {
  renderMcMotdPreview,
} from "@/components/ServerIdentityModal";
import TelemetryStrip from "@/components/TelemetryStrip";
import AuroraShaderBg from "@/components/reactbits/AuroraShaderBg";
import BlurText from "@/components/reactbits/BlurText";
import ClickSpark from "@/components/reactbits/ClickSpark";
import GlassSurface from "@/components/reactbits/GlassSurface";
import type {
  McServer,
  OverviewResponse,
  ServerStatus,
  SystemTelemetry,
} from "@/lib/types";

type ActiveTab = "overview" | "content" | "config" | "options";

const STATUS_DOT: Record<ServerStatus, string> = {
  running: "bg-[#1BD96A] shadow-[0_0_8px_#1BD96A]",
  starting: "bg-amber-400 animate-pulse",
  installing: "bg-sky-400 animate-pulse",
  stopping: "bg-amber-400 animate-pulse",
  stopped: "bg-zinc-500",
  crashed: "bg-red-400 shadow-[0_0_8px_#F87171]",
};

function formatUptime(startedAt: string | null, nowMs: number): string {
  if (!startedAt) return "Offline";
  const diffSec = Math.max(
    0,
    Math.floor((nowMs - new Date(startedAt).getTime()) / 1000)
  );
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  if (h > 0) return `${h}h ${m}m ${String(s).padStart(2, "0")}s`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

function UptimeClock({
  startedAt,
  status,
}: {
  startedAt: string | null;
  status: ServerStatus;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const active = status === "running" || status === "starting";

  useEffect(() => {
    if (!active || !startedAt) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active, startedAt]);

  if (!active) {
    return <>{status === "crashed" ? "Crashed" : "Offline"}</>;
  }
  return <>{formatUptime(startedAt, nowMs)}</>;
}

export default function DashboardClient() {
  const router = useRouter();
  const [system, setSystem] = useState<SystemTelemetry | null>(null);
  const [servers, setServers] = useState<McServer[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("overview");
  const [agentError, setAgentError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [crashModalOpen, setCrashModalOpen] = useState(false);
  const [identityModalOpen, setIdentityModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [powerBusy, setPowerBusy] = useState<string | null>(null);
  const [powerError, setPowerError] = useState<string | null>(null);

  const [playerBusy, setPlayerBusy] = useState<string | null>(null);
  const [playerMsg, setPlayerMsg] = useState<string | null>(null);
  const [playerFilter, setPlayerFilter] = useState("");

  const [editRamMb, setEditRamMb] = useState<number>(4096);
  const [savingRam, setSavingRam] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const tabBarRef = useRef<HTMLDivElement>(null);
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pillStyle, setPillStyle] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/panel/overview", { cache: "no-store" });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = (await res.json()) as OverviewResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to load telemetry");
      }
      setAgentError(null);
      setSystem(data.system);
      setServers(data.servers || []);
      setSelectedId((prev) => {
        if (prev && (data.servers || []).some((s) => s.id === prev)) return prev;
        return data.servers?.[0]?.id ?? null;
      });
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : "Failed to reach backend");
    }
  }, [router]);

  useEffect(() => {
    void fetchOverview();
    const timer = setInterval(() => {
      void fetchOverview();
    }, 4000);
    return () => clearInterval(timer);
  }, [fetchOverview]);

  const activeServer = useMemo(
    () => servers.find((s) => s.id === selectedId) ?? null,
    [servers, selectedId]
  );

  useLayoutEffect(() => {
    const updatePill = () => {
      const btn = tabBtnRefs.current[activeTab];
      const container = tabBarRef.current;
      if (!btn || !container) return;
      setPillStyle({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        ready: true,
      });
    };
    updatePill();
    window.addEventListener("resize", updatePill, { passive: true });
    return () => window.removeEventListener("resize", updatePill);
  }, [activeTab, activeServer?.software, activeServer?.id]);

  useEffect(() => {
    if (activeServer) {
      setEditRamMb(activeServer.ramMb);
      setConfirmDelete(false);
      setPowerError(null);
      setPlayerMsg(null);
    }
  }, [activeServer?.id, activeServer?.ramMb]);

  const handleStatusSync = useCallback((serverId: string, status: ServerStatus) => {
    setServers((prev) =>
      prev.map((s) => (s.id === serverId ? { ...s, status } : s))
    );
  }, []);

  const handlePlayersSync = useCallback((serverId: string, players: string[]) => {
    setServers((prev) =>
      prev.map((s) =>
        s.id === serverId ? { ...s, players, playerCount: players.length } : s
      )
    );
  }, []);

  async function handlePower(action: "start" | "stop" | "restart" | "kill") {
    if (!activeServer) return;
    setPowerBusy(action);
    setPowerError(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(activeServer.id)}/power`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        }
      );
      const data = (await res.json()) as { server?: McServer; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Power action "${action}" failed`);
      }
      if (data.server) {
        setServers((prev) =>
          prev.map((s) => (s.id === data.server!.id ? data.server! : s))
        );
      }
      void fetchOverview();
    } catch (err) {
      setPowerError(err instanceof Error ? err.message : "Power action failed");
    } finally {
      setPowerBusy(null);
    }
  }

  async function handlePlayerAction(player: string, action: "op" | "kick" | "ban") {
    if (!activeServer) return;
    setPlayerBusy(`${player}:${action}`);
    setPlayerMsg(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(activeServer.id)}/players`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ player, action }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPlayerMsg(data.error || `Failed to ${action} ${player}`);
      } else {
        setPlayerMsg(`/${action} ${player}`);
      }
    } finally {
      setPlayerBusy(null);
    }
  }

  async function handleSaveRam() {
    if (!activeServer) return;
    setSavingRam(true);
    setPowerError(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(activeServer.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ramMb: editRamMb }),
        }
      );
      const data = (await res.json()) as { server?: McServer; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to update RAM");
      if (data.server) {
        setServers((prev) =>
          prev.map((s) => (s.id === data.server!.id ? data.server! : s))
        );
      }
      void fetchOverview();
    } catch (err) {
      setPowerError(err instanceof Error ? err.message : "RAM update failed");
    } finally {
      setSavingRam(false);
    }
  }

  async function handleDeleteServer() {
    if (!activeServer) return;
    setDeleting(true);
    setPowerError(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(activeServer.id)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to delete server");
      setConfirmDelete(false);
      setSelectedId(null);
      await fetchOverview();
    } catch (err) {
      setPowerError(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  async function handleCopyAddress(server: McServer) {
    await navigator.clipboard.writeText(server.address);
    setCopiedId(server.id);
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const maxSafeRamMb = useMemo(() => {
    const raw = system?.memory.maxAllocatableRamMb ?? 20480;
    return Math.max(2048, Math.floor(raw / 512) * 512);
  }, [system]);

  const startGuardrailBlocked = useMemo(() => {
    if (!activeServer || !system) return false;
    if (activeServer.status !== "stopped" && activeServer.status !== "crashed") {
      return false;
    }
    return (
      system.memory.activeAllocatedRamMb + activeServer.ramMb >
      system.memory.maxAllocatableRamMb
    );
  }, [activeServer, system]);

  const filteredPlayers = useMemo(() => {
    const list = activeServer?.players || [];
    const q = playerFilter.trim().toLowerCase();
    return q ? list.filter((p) => p.toLowerCase().includes(q)) : list;
  }, [activeServer?.players, playerFilter]);

  const navTabs = useMemo(
    () => [
      { id: "overview" as const, label: "Overview", icon: Terminal },
      {
        id: "content" as const,
        label: activeServer?.software === "paper" ? "Plugins" : "Content",
        icon: Package,
      },
      { id: "config" as const, label: "Files & Config", icon: FolderOpen },
      { id: "options" as const, label: "Options", icon: Sliders },
    ],
    [activeServer?.software]
  );

  const isRunningOrStarting =
    activeServer?.status === "running" || activeServer?.status === "starting";

  return (
    <ClickSpark sparkColor="#1BD96A">
      <div className="relative flex min-h-screen bg-[#080A0D] text-[#ECF0F5]">
        <AuroraShaderBg />

        {/* Left Slim Icon Rail (Modrinth App Style, 68px wide) */}
        <aside className="sticky top-0 z-30 hidden h-screen w-[68px] shrink-0 flex-col items-center justify-between border-r border-white/[0.08] bg-[#0B0D12]/86 py-4 backdrop-blur-2xl lg:flex">
          <div className="flex flex-col items-center gap-3">
            <div
              title="play.sim0nek.com"
              className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.07] text-white transition hover:bg-white/[0.12]"
            >
              <BrandLogo className="h-6 w-6" />
            </div>

            <div className="my-1 h-px w-7 bg-white/[0.08]" />

            {/* Server Instances Icons */}
            <div className="flex flex-col items-center gap-2.5">
              {servers.map((srv) => {
                const selected = srv.id === activeServer?.id;
                const dotClass = STATUS_DOT[srv.status] || STATUS_DOT.stopped;
                return (
                  <button
                    key={srv.id}
                    type="button"
                    title={`${srv.name} (${srv.software} ${srv.mcVersion})`}
                    onClick={() => setSelectedId(srv.id)}
                    className={`group relative flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                      selected
                        ? "bg-[#1BD96A]/20 ring-2 ring-[#1BD96A]"
                        : "bg-white/[0.05] hover:bg-white/[0.1]"
                    }`}
                  >
                    <div className="h-9 w-9 overflow-hidden rounded-xl">
                      {srv.hasIcon ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/panel/servers/${encodeURIComponent(srv.id)}/icon?v=${srv.iconUpdatedAt || 1}`}
                          alt={srv.name}
                          className="h-full w-full object-cover"
                          style={{ imageRendering: "pixelated" }}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-zinc-300">
                          <BrandLogo className="h-5 w-5" />
                        </div>
                      )}
                    </div>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0D1015] ${dotClass}`}
                    />
                  </button>
                );
              })}

              <button
                type="button"
                title="Create Server"
                onClick={() => setCreateOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.05] text-zinc-300 transition hover:bg-[#1BD96A] hover:text-[#09130D]"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              title="Sign out"
              onClick={handleLogout}
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#9AA6B8] transition hover:bg-red-500/15 hover:text-red-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative z-10 flex h-full w-72 flex-col justify-between bg-[#0E1117]/95 p-4 backdrop-blur-2xl">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <BrandLogo className="h-6 w-6 text-white" />
                    <span className="font-display text-sm font-bold text-white">
                      play.sim0nek.com
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-lg p-1 text-zinc-400"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(true);
                    setMobileNavOpen(false);
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1BD96A] py-2.5 font-display text-xs font-bold text-[#09130D]"
                >
                  <Plus className="h-4 w-4" />
                  Create Server
                </button>

                <div className="space-y-1.5">
                  {servers.map((srv) => (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(srv.id);
                        setMobileNavOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs ${
                        srv.id === activeServer?.id
                          ? "bg-[#1BD96A]/15 text-[#6EE7A8]"
                          : "bg-white/[0.04] text-zinc-300"
                      }`}
                    >
                      <span className="truncate font-semibold">{srv.name}</span>
                      <span className={`h-2 w-2 rounded-full ${STATUS_DOT[srv.status]}`} />
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white/[0.06] py-2 font-mono text-xs text-zinc-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </aside>
          </div>
        )}

        {/* Center Main Workspace */}
        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          {/* Mobile Bar */}
          <header className="flex items-center justify-between border-b border-white/[0.06] bg-[#0D1015]/80 px-4 py-3 backdrop-blur-xl lg:hidden">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-lg p-1.5 text-zinc-300"
              >
                <Menu className="h-5 w-5" />
              </button>
              <BrandLogo className="h-5 w-5 text-white" />
              <span className="font-display text-sm font-bold text-white">
                play.sim0nek.com
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#1BD96A] px-3 py-1.5 font-display text-xs font-bold text-[#09130D]"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          </header>

          <main className="mx-auto w-full max-w-[1620px] flex-1 space-y-5 px-5 py-6 lg:px-10 lg:py-7">
            {!activeServer ? (
              <div className="space-y-5">
                <TelemetryStrip
                  system={system}
                  activeServer={null}
                  agentError={agentError}
                />
                <div className="mc-panel-glass flex min-h-[420px] flex-col items-center justify-center rounded-2xl p-10 text-center">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/[0.06] text-white">
                    <BrandLogo className="h-9 w-9" />
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white">
                    <BlurText text="Ready to launch on play.sim0nek.com" />
                  </h2>
                  <p className="mt-2 max-w-lg text-sm text-zinc-300">
                    Create a custom Paper, Fabric, NeoForge, or Vanilla server with
                    exact loader version control — or import a Modrinth{" "}
                    <code className="text-[#6EE7A8]">.mrpack</code> modpack.
                  </p>
                  <button
                    type="button"
                    onClick={() => setCreateOpen(true)}
                    className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1BD96A] px-5 py-2.5 font-display text-sm font-bold text-[#09130D] transition hover:bg-[#2EE37A]"
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" />
                    Create First Server
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Unboxed Clean Modrinth Server Header (Matches Reference Images) */}
                <div className="flex flex-wrap items-center justify-between gap-5">
                  <div className="flex min-w-0 items-center gap-4">
                    {/* Clickable 64x64 Rounded Server Logo */}
                    <button
                      type="button"
                      onClick={() => setIdentityModalOpen(true)}
                      title="Click to customize server logo & MOTD"
                      className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-white/[0.07] shadow-lg transition hover:ring-2 hover:ring-[#1BD96A]/70"
                    >
                      {activeServer.hasIcon ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/panel/servers/${encodeURIComponent(activeServer.id)}/icon?v=${activeServer.iconUpdatedAt || 1}`}
                          alt={activeServer.name}
                          className="h-full w-full object-cover"
                          style={{ imageRendering: "pixelated" }}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-zinc-200">
                          <BrandLogo className="h-8 w-8" />
                        </div>
                      )}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition group-hover:opacity-100">
                        <Camera className="h-5 w-5 text-[#1BD96A]" />
                      </div>
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <h1 className="font-display text-3xl font-bold tracking-tight text-white">
                          <BlurText text={activeServer.name} />
                        </h1>
                        <button
                          type="button"
                          onClick={() => setIdentityModalOpen(true)}
                          title="Edit logo, title & MOTD"
                          className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>

                      {/* MOTD text directly under the Server Name */}
                      <div
                        onClick={() => setIdentityModalOpen(true)}
                        title="Click to edit MOTD subtitle"
                        className="mt-0.5 cursor-pointer truncate font-mono text-xs text-zinc-300 hover:text-white"
                      >
                        {renderMcMotdPreview(activeServer.motd || activeServer.name)}
                      </div>

                      {/* Clean Borderless Metadata Strip (Zero Outlined Pills, High Contrast) */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#CBD5E1]">
                        <span className="inline-flex items-center gap-1.5">
                          <Gamepad2 className="h-3.5 w-3.5 text-[#9AA6B8]" />
                          Minecraft {activeServer.mcVersion}
                        </span>
                        <span className="inline-flex items-center gap-1.5 capitalize">
                          <Box className="h-3.5 w-3.5 text-[#9AA6B8]" />
                          {activeServer.software}
                          {activeServer.loaderVersion &&
                          activeServer.software !== "vanilla"
                            ? ` ${activeServer.loaderVersion}`
                            : ""}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyAddress(activeServer)}
                          className="inline-flex items-center gap-1.5 text-[#E2E8F0] transition hover:text-[#6EE7A8]"
                          title="Click to copy server address"
                        >
                          <Link2 className="h-3.5 w-3.5 text-[#9AA6B8]" />
                          <span>{activeServer.address}</span>
                          {copiedId === activeServer.id ? (
                            <Check className="h-3.5 w-3.5 text-[#1BD96A]" />
                          ) : (
                            <Copy className="h-3 w-3 opacity-75" />
                          )}
                        </button>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-[#9AA6B8]" />
                          <UptimeClock
                            startedAt={activeServer.startedAt}
                            status={activeServer.status}
                          />
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Clean Modrinth Action Controls (No Harsh Outlines) */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {(activeServer.status === "crashed" ||
                      Boolean(activeServer.installError)) && (
                      <button
                        type="button"
                        onClick={() => setCrashModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-4 py-2.5 font-display text-xs font-bold text-amber-300 transition hover:bg-amber-500/30"
                      >
                        <Sparkles className="h-4 w-4" />
                        Inspect Crash
                      </button>
                    )}

                    {isRunningOrStarting ? (
                      <>
                        <button
                          type="button"
                          disabled={powerBusy !== null}
                          onClick={() => void handlePower("stop")}
                          className="inline-flex items-center gap-2 rounded-xl bg-white/[0.07] px-4 py-2.5 font-display text-xs font-semibold text-zinc-100 transition hover:bg-white/[0.13] disabled:opacity-40"
                        >
                          {powerBusy === "stop" ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Square className="h-3.5 w-3.5 fill-current" />
                          )}
                          Stop
                        </button>

                        <button
                          type="button"
                          disabled={powerBusy !== null}
                          onClick={() => void handlePower("restart")}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#1BD96A] px-5 py-2.5 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:opacity-40"
                        >
                          <RotateCw
                            className={`h-4 w-4 ${
                              powerBusy === "restart" ? "animate-spin" : ""
                            }`}
                          />
                          Restart
                        </button>

                        <button
                          type="button"
                          title="Force Kill (SIGKILL)"
                          disabled={powerBusy !== null}
                          onClick={() => void handlePower("kill")}
                          className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/15 text-red-300 transition hover:bg-red-500/25 disabled:opacity-40"
                        >
                          <Skull className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={
                          powerBusy !== null ||
                          startGuardrailBlocked ||
                          activeServer.status === "installing" ||
                          activeServer.status === "stopping"
                        }
                        onClick={() => void handlePower("start")}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#1BD96A] px-5 py-2.5 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {powerBusy === "start" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Play className="h-4 w-4 fill-current" />
                        )}
                        Start
                      </button>
                    )}
                  </div>
                </div>

                {/* Sticky Floating React Bits Liquid Glass Tab Bar (Exact User Preset) */}
                <div className="sticky top-4 z-30 w-fit">
                  <GlassSurface
                    width="fit-content"
                    height={56}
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
                    <div
                      ref={tabBarRef}
                      className="relative flex h-full items-center gap-1 px-2"
                    >
                      {/* Animated sliding active tab pill */}
                      <div
                        aria-hidden="true"
                        style={{
                          transform: `translate3d(${pillStyle.left}px, 0, 0)`,
                          width: `${pillStyle.width}px`,
                          opacity: pillStyle.ready ? 1 : 0,
                        }}
                        className="pointer-events-none absolute top-2 bottom-2 left-0 rounded-full bg-[#1BD96A]/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_0_18px_rgba(27,217,106,0.2)] transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      />
                      {navTabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            ref={(el) => {
                              tabBtnRefs.current[tab.id] = el;
                            }}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`relative z-10 inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-xs font-semibold transition-colors duration-200 ${
                              active
                                ? "text-[#86EFAC]"
                                : "text-[#E2E8F0] drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)] hover:text-white"
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {tab.label}
                          </button>
                        );
                      })}
                      <Link
                        href="/map"
                        className="relative z-10 inline-flex items-center gap-2 rounded-full px-4 py-2 font-display text-xs font-semibold text-[#E2E8F0] drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)] transition-colors duration-200 hover:bg-white/[0.08] hover:text-white"
                      >
                        <MapIcon className="h-3.5 w-3.5" />
                        Map
                      </Link>
                    </div>
                  </GlassSurface>
                </div>

                {/* Alert Banners */}
                {(activeServer.status === "crashed" ||
                  Boolean(activeServer.installError)) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-red-500/15 px-5 py-3.5 text-xs text-red-100 backdrop-blur-md">
                    <div className="flex items-center gap-2.5">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                      <span>
                        <strong>Server Crashed:</strong>{" "}
                        {activeServer.installError ||
                          "Process terminated unexpectedly. Run Gemini Crash Inspector to diagnose and auto-fix."}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCrashModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1BD96A] px-3.5 py-1.5 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Inspect Crash
                    </button>
                  </div>
                )}

                {startGuardrailBlocked && system && (
                  <div className="flex items-start gap-2.5 rounded-2xl bg-amber-500/15 px-5 py-3 text-xs text-amber-100 backdrop-blur-md">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      <strong>RAM Guardrail Active:</strong> Starting this server (
                      {(activeServer.ramMb / 1024).toFixed(1)} GiB) would push active
                      heap to{" "}
                      {(
                        (system.memory.activeAllocatedRamMb + activeServer.ramMb) /
                        1024
                      ).toFixed(1)}{" "}
                      GiB, exceeding the safe{" "}
                      {(system.memory.maxAllocatableRamMb / 1024).toFixed(1)} GiB cap.
                    </span>
                  </div>
                )}

                {powerError && (
                  <div className="rounded-2xl bg-red-500/15 px-5 py-3 text-xs text-red-200">
                    {powerError}
                  </div>
                )}

                {/* Active Tab Content */}
                {activeTab === "overview" && (
                  <div className="space-y-5">
                    <TelemetryStrip
                      system={system}
                      activeServer={activeServer}
                      agentError={agentError}
                    />
                    <ConsoleTab
                      server={activeServer}
                      onStatusSync={handleStatusSync}
                      onPlayersSync={handlePlayersSync}
                    />
                  </div>
                )}

                {activeTab === "content" && <ModsTab server={activeServer} />}

                {activeTab === "config" && <ConfigTab server={activeServer} />}

                {activeTab === "options" && (
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div className="mc-panel-glass rounded-2xl p-6">
                      <h3 className="font-display text-base font-bold text-white">
                        Memory Allocation (ARM64 Aikar G1GC)
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">
                        Adjust JVM heap size when the server is offline.
                      </p>

                      <div className="mt-5">
                        <div className="mb-2 flex items-center justify-between font-mono text-xs">
                          <span className="text-zinc-400">Allocated Heap</span>
                          <span className="font-bold text-[#1BD96A]">
                            {(editRamMb / 1024).toFixed(1)} GB ({editRamMb} MB)
                          </span>
                        </div>
                        <input
                          type="range"
                          min={2048}
                          max={maxSafeRamMb}
                          step={512}
                          disabled={
                            activeServer.status !== "stopped" &&
                            activeServer.status !== "crashed"
                          }
                          value={Math.min(editRamMb, maxSafeRamMb)}
                          onChange={(e) => setEditRamMb(Number(e.target.value))}
                          className="modrinth-slider w-full disabled:opacity-40"
                        />
                        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setIdentityModalOpen(true)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-3.5 py-2 font-display text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.12] hover:text-white"
                            >
                              <Camera className="h-3.5 w-3.5 text-[#1BD96A]" />
                              Logo &amp; MOTD
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={
                              savingRam ||
                              editRamMb === activeServer.ramMb ||
                              (activeServer.status !== "stopped" &&
                                activeServer.status !== "crashed")
                            }
                            onClick={() => void handleSaveRam()}
                            className="rounded-xl bg-[#1BD96A] px-4 py-2 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:opacity-40"
                          >
                            {savingRam ? "Saving..." : "Update RAM"}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="mc-panel-glass rounded-2xl p-6">
                      <h3 className="font-display text-base font-bold text-red-300">
                        Danger Zone
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">
                        Permanently stop and delete{" "}
                        <span className="font-mono text-zinc-200">
                          /opt/mc-servers/{activeServer.id}
                        </span>{" "}
                        including worlds, mods, and configs.
                      </p>

                      {!confirmDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-red-500/15 px-4 py-2 font-display text-xs font-semibold text-red-200 transition hover:bg-red-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Server
                        </button>
                      ) : (
                        <div className="mt-4 space-y-3 rounded-xl bg-red-950/40 p-4">
                          <p className="text-xs text-red-200">
                            Confirm permanent deletion of{" "}
                            <strong>{activeServer.name}</strong>? This cannot be
                            undone.
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => void handleDeleteServer()}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 font-display text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                            >
                              {deleting ? "Deleting..." : "Yes, Delete Permanently"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(false)}
                              className="rounded-xl bg-white/[0.08] px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.15]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </main>
        </div>

        {/* Right Online Players Rail (Modrinth App Style, visible on xl+) */}
        {activeServer && (
          <aside className="sticky top-0 z-20 hidden h-screen w-64 shrink-0 flex-col justify-between border-l border-white/[0.08] bg-[#0B0D12]/82 p-4 backdrop-blur-2xl xl:flex">
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#1BD96A]" />
                  <span className="font-display text-sm font-bold text-white">
                    Players
                  </span>
                </div>
                <span className="rounded-full bg-white/[0.08] px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-200">
                  {activeServer.players.length}
                </span>
              </div>

              <input
                type="text"
                value={playerFilter}
                onChange={(e) => setPlayerFilter(e.target.value)}
                placeholder="Search players..."
                className="w-full rounded-xl bg-black/35 px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:bg-black/50 focus:outline-none focus:ring-1 focus:ring-[#1BD96A]/50"
              />

              <div className="space-y-1.5">
                <div className="px-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Online — {filteredPlayers.length}
                </div>

                {filteredPlayers.length === 0 ? (
                  <div className="rounded-xl bg-white/[0.03] px-3 py-6 text-center text-xs text-zinc-500">
                    {activeServer.players.length === 0
                      ? "No players online"
                      : "No matches"}
                  </div>
                ) : (
                  filteredPlayers.map((player) => (
                    <div
                      key={player}
                      className="group rounded-xl bg-white/[0.04] p-2.5 transition hover:bg-white/[0.08]"
                    >
                      <div className="flex items-center gap-2.5">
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
                            In game
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          disabled={playerBusy !== null}
                          onClick={() => void handlePlayerAction(player, "op")}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#1BD96A]/15 py-1 font-mono text-[10px] text-[#6EE7A8] transition hover:bg-[#1BD96A]/25 disabled:opacity-50"
                        >
                          <Crown className="h-3 w-3" />
                          OP
                        </button>
                        <button
                          type="button"
                          disabled={playerBusy !== null}
                          onClick={() => void handlePlayerAction(player, "kick")}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-white/[0.06] py-1 font-mono text-[10px] text-zinc-200 transition hover:bg-white/[0.12] disabled:opacity-50"
                        >
                          <UserMinus className="h-3 w-3" />
                          Kick
                        </button>
                        <button
                          type="button"
                          disabled={playerBusy !== null}
                          onClick={() => void handlePlayerAction(player, "ban")}
                          className="inline-flex items-center justify-center gap-1 rounded-lg bg-red-500/15 py-1 font-mono text-[10px] text-red-300 transition hover:bg-red-500/25 disabled:opacity-50"
                        >
                          <Ban className="h-3 w-3" />
                          Ban
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {playerMsg && (
                <div className="rounded-xl bg-[#1BD96A]/15 px-3 py-2 font-mono text-[11px] text-[#6EE7A8]">
                  Executed {playerMsg}
                </div>
              )}
            </div>

            {/* Host Footer */}
            <div className="space-y-1.5 rounded-xl bg-white/[0.04] p-3 font-mono text-[11px] text-zinc-400">
              <div className="flex items-center justify-between">
                <span>Node</span>
                <span className="text-zinc-200">{system?.hostname || "mc-host"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Backend</span>
                <span className="text-[#6EE7A8]">api.sim0nek.com</span>
              </div>
            </div>
          </aside>
        )}
      </div>

      <CreateServerModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        system={system}
        existingServers={servers}
        onCreated={(srv) => {
          setServers((prev) => [...prev, srv]);
          setSelectedId(srv.id);
          setActiveTab("overview");
          void fetchOverview();
        }}
      />

      <CrashInspectorModal
        open={crashModalOpen}
        server={activeServer}
        onClose={() => setCrashModalOpen(false)}
        onApplied={() => {
          void fetchOverview();
        }}
      />

      <ServerIdentityModal
        open={identityModalOpen}
        server={activeServer}
        onClose={() => setIdentityModalOpen(false)}
        onSaved={(updated) => {
          setServers((prev) =>
            prev.map((s) => (s.id === updated.id ? updated : s))
          );
          void fetchOverview();
        }}
      />

      <GeminiStrandsWidget activeServer={activeServer} />
    </ClickSpark>
  );
}
