"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  Check,
  Clock,
  Copy,
  Loader2,
  LogOut,
  Menu,
  Package,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Settings,
  Skull,
  Sliders,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import ConfigTab from "@/components/ConfigTab";
import ConsoleTab from "@/components/ConsoleTab";
import CrashInspectorModal from "@/components/CrashInspectorModal";
import CreateServerModal from "@/components/CreateServerModal";
import ModsTab from "@/components/ModsTab";
import ServerIdentityModal, {
  renderMcMotdPreview,
} from "@/components/ServerIdentityModal";
import TelemetryStrip from "@/components/TelemetryStrip";
import AuroraShaderBg from "@/components/reactbits/AuroraShaderBg";
import BlurText from "@/components/reactbits/BlurText";
import ClickSpark from "@/components/reactbits/ClickSpark";
import GlassSurface from "@/components/reactbits/GlassSurface";
import ShinyText from "@/components/reactbits/ShinyText";
import type {
  McServer,
  OverviewResponse,
  ServerStatus,
  SystemTelemetry,
} from "@/lib/types";

type ActiveTab = "console" | "mods" | "config" | "settings";

const STATUS_STYLE: Record<
  ServerStatus,
  { dot: string; text: string; bg: string; label: string }
> = {
  running: {
    dot: "bg-[#1BD96A] shadow-[0_0_8px_#1BD96A]",
    text: "text-[#6EE7A8]",
    bg: "bg-[#1BD96A]/15 border-[#1BD96A]/35",
    label: "Online",
  },
  starting: {
    dot: "bg-amber-400 animate-pulse",
    text: "text-amber-300",
    bg: "bg-amber-500/15 border-amber-500/35",
    label: "Starting",
  },
  installing: {
    dot: "bg-sky-400 animate-pulse",
    text: "text-sky-300",
    bg: "bg-sky-500/15 border-sky-500/35",
    label: "Installing",
  },
  stopping: {
    dot: "bg-amber-400 animate-pulse",
    text: "text-amber-300",
    bg: "bg-amber-500/15 border-amber-500/35",
    label: "Stopping",
  },
  stopped: {
    dot: "bg-zinc-500",
    text: "text-zinc-400",
    bg: "bg-white/[0.05] border-white/[0.1]",
    label: "Offline",
  },
  crashed: {
    dot: "bg-red-400 shadow-[0_0_8px_#F87171]",
    text: "text-red-300",
    bg: "bg-red-500/15 border-red-500/35",
    label: "Crashed",
  },
};

function formatUptime(startedAt: string | null, nowMs: number): string {
  if (!startedAt) return "0m 00s";
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  if (h > 0) return `${h}h ${m}m ${String(s).padStart(2, "0")}s`;
  return `${m}m ${String(s).padStart(2, "0")}s`;
}

export default function DashboardClient() {
  const router = useRouter();
  const [system, setSystem] = useState<SystemTelemetry | null>(null);
  const [servers, setServers] = useState<McServer[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("console");
  const [agentError, setAgentError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [crashModalOpen, setCrashModalOpen] = useState(false);
  const [identityModalOpen, setIdentityModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [powerBusy, setPowerBusy] = useState<string | null>(null);
  const [powerError, setPowerError] = useState<string | null>(null);

  const [editRamMb, setEditRamMb] = useState<number>(4096);
  const [savingRam, setSavingRam] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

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

  useEffect(() => {
    if (activeServer) {
      setEditRamMb(activeServer.ramMb);
      setConfirmDelete(false);
      setPowerError(null);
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

  const navItems = useMemo(
    () => [
      { id: "console" as const, label: "Overview & Console", icon: Terminal },
      {
        id: "mods" as const,
        label:
          activeServer?.software === "paper"
            ? "Plugins & .mrpack"
            : "Mods & .mrpack",
        icon: Package,
      },
      { id: "config" as const, label: "Config & Whitelist", icon: Sliders },
      { id: "settings" as const, label: "Settings", icon: Settings },
    ],
    [activeServer?.software]
  );

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0E1117]/70 p-4 backdrop-blur-2xl">
      <div className="space-y-5">
        {/* Monochrome Brand Header */}
        <div className="flex items-center justify-between px-1 pt-1">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white">
              <BrandLogo className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold tracking-tight text-white">
                play.sim0nek.com
              </div>
              <div className="font-mono text-[10px] uppercase tracking-wider">
                <ShinyText text="24 GB ARM64 HOST" />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/5 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Create Server Primary CTA */}
        <button
          type="button"
          onClick={() => {
            setCreateOpen(true);
            setMobileNavOpen(false);
          }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1BD96A] px-4 py-2.5 font-display text-xs font-bold text-[#09130D] shadow-lg shadow-[#1BD96A]/15 transition hover:bg-[#2EE37A] active:scale-[0.99]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          Create Server
        </button>

        {/* Server Instances Switcher */}
        <div className="space-y-2">
          <div className="px-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
            Servers ({servers.length})
          </div>

          {servers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.1] bg-black/25 px-3 py-4 text-center text-xs text-zinc-500">
              No servers yet
            </div>
          ) : (
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
              {servers.map((srv) => {
                const selected = srv.id === activeServer?.id;
                const st = STATUS_STYLE[srv.status] || STATUS_STYLE.stopped;
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(srv.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl border p-2.5 text-left transition ${
                      selected
                        ? "border-[#1BD96A]/50 bg-white/[0.08] shadow-sm"
                        : "border-transparent bg-white/[0.02] hover:border-white/[0.08] hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#111317]">
                      {srv.hasIcon ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/panel/servers/${encodeURIComponent(srv.id)}/icon?v=${srv.iconUpdatedAt || 1}`}
                          alt={srv.name}
                          className="h-full w-full object-cover"
                          style={{ imageRendering: "pixelated" }}
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-zinc-400">
                          <BrandLogo className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate font-display text-xs font-bold text-white">
                          {srv.name}
                        </span>
                        <span className={`h-2 w-2 shrink-0 rounded-full ${st.dot}`} />
                      </div>
                      <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] text-zinc-400">
                        <span className="uppercase">
                          {srv.software} {srv.mcVersion}
                        </span>
                        <span>{(srv.ramMb / 1024).toFixed(1)}G</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Active Server Section Navigation */}
        {activeServer && (
          <div className="space-y-1.5 border-t border-white/[0.08] pt-4">
            <div className="px-2 font-mono text-[10px] uppercase tracking-[0.14em] text-zinc-400">
              Manage
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 font-display text-xs font-semibold transition ${
                    active
                      ? "border border-[#1BD96A]/30 bg-[#1BD96A]/15 text-[#6EE7A8]"
                      : "text-zinc-300 hover:bg-white/[0.05] hover:text-white"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      active ? "text-[#1BD96A]" : "text-zinc-400"
                    }`}
                  />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Sidebar Footer */}
      <div className="space-y-3 border-t border-white/[0.08] pt-4">
        <div className="rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2.5 font-mono text-[10px] text-zinc-400">
          <div className="flex items-center justify-between">
            <span>Node</span>
            <span className="text-zinc-200">{system?.hostname || "mc-host"}</span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span>API</span>
            <span className="text-[#6EE7A8]">api.sim0nek.com</span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3 py-2 font-mono text-xs text-zinc-200 transition hover:border-white/20 hover:bg-white/[0.08]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <ClickSpark sparkColor="#1BD96A">
      <div className="relative flex min-h-screen bg-[#080A0D] text-[#ECF0F5]">
        {/* React Bits Animated WebGL2 Aurora Background */}
        <AuroraShaderBg />

        {/* Desktop Fixed Liquid Glass Sidebar */}
        <aside className="sticky top-0 z-20 hidden h-screen w-64 shrink-0 border-r border-white/[0.08] lg:block">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/75 backdrop-blur-sm"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative z-10 h-full w-72 border-r border-white/[0.08]">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Full-Viewport Command Workspace */}
        <div className="relative z-10 flex min-w-0 flex-1 flex-col">
          {/* Mobile Header */}
          <header className="flex items-center justify-between border-b border-white/[0.08] bg-[#0E1117]/80 px-4 py-3 backdrop-blur-xl lg:hidden">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/5"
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

          <main className="mx-auto w-full max-w-[1840px] space-y-5 p-4 sm:p-6 lg:px-8 lg:py-6">
            <TelemetryStrip system={system} agentError={agentError} />

            {!activeServer ? (
              <GlassSurface className="flex min-h-[420px] flex-col items-center justify-center p-10 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06] text-white">
                  <BrandLogo className="h-9 w-9" />
                </div>
                <h2 className="font-display text-2xl font-bold text-white">
                  <BlurText text="Ready to launch on play.sim0nek.com" />
                </h2>
                <p className="mt-2 max-w-lg text-sm text-zinc-300">
                  Create a custom Paper, Fabric, NeoForge, or Vanilla server with exact
                  loader version control — or import a Modrinth{" "}
                  <code className="text-[#6EE7A8]">.mrpack</code> modpack with
                  automatic server-side filtering.
                </p>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#1BD96A] px-5 py-2.5 font-display text-sm font-bold text-[#09130D] transition hover:bg-[#2EE37A]"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" />
                  Create First Server
                </button>
              </GlassSurface>
            ) : (
              <>
                {/* Modrinth-Style Liquid Glass Server Header */}
                <GlassSurface className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-4">
                      {/* Clickable 56x56 Server Logo */}
                      <button
                        type="button"
                        onClick={() => setIdentityModalOpen(true)}
                        title="Change server logo, title & MOTD"
                        className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#101318] transition hover:border-[#1BD96A]/60"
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
                          <div className="flex h-full w-full items-center justify-center text-zinc-300">
                            <BrandLogo className="h-7 w-7" />
                          </div>
                        )}
                        <div className="absolute inset-0 flex items-center justify-center bg-black/65 opacity-0 transition group-hover:opacity-100">
                          <Camera className="h-4 w-4 text-[#1BD96A]" />
                        </div>
                      </button>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                            <BlurText text={activeServer.name} />
                          </h2>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 font-mono text-xs ${
                              STATUS_STYLE[activeServer.status].bg
                            } ${STATUS_STYLE[activeServer.status].text}`}
                          >
                            <span
                              className={`h-2 w-2 rounded-full ${
                                STATUS_STYLE[activeServer.status].dot
                              }`}
                            />
                            {STATUS_STYLE[activeServer.status].label}
                          </span>
                          <button
                            type="button"
                            onClick={() => setIdentityModalOpen(true)}
                            title="Edit logo, title & MOTD"
                            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.05] px-2 py-1 font-mono text-[10px] text-zinc-300 transition hover:border-[#1BD96A]/50 hover:text-white"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit Look
                          </button>
                        </div>

                        {/* MOTD / Text Under Title */}
                        <div
                          onClick={() => setIdentityModalOpen(true)}
                          title="Click to edit MOTD text"
                          className="mt-1 cursor-pointer truncate font-mono text-xs text-zinc-300 hover:text-white"
                        >
                          {renderMcMotdPreview(
                            activeServer.motd || activeServer.name
                          )}
                        </div>

                        {/* Compact Metadata Row */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-2.5 font-mono text-xs text-zinc-300">
                          <span className="rounded-lg border border-white/[0.08] bg-black/35 px-2.5 py-1 text-[11px] uppercase">
                            {activeServer.software} {activeServer.mcVersion}
                            {activeServer.loaderVersion &&
                            activeServer.software !== "vanilla"
                              ? ` · ${activeServer.loaderVersion}`
                              : ""}
                          </span>

                          <button
                            type="button"
                            onClick={() => void handleCopyAddress(activeServer)}
                            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-black/35 px-3 py-1 text-[11px] text-zinc-200 transition hover:border-[#1BD96A]/60 hover:text-white"
                          >
                            <span>{activeServer.address}</span>
                            {copiedId === activeServer.id ? (
                              <Check className="h-3.5 w-3.5 text-[#1BD96A]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5 text-zinc-400" />
                            )}
                          </button>

                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-black/25 px-2.5 py-1 text-[11px] text-zinc-400">
                            <Clock className="h-3 w-3 text-[#1BD96A]" />
                            {activeServer.status === "running" ||
                            activeServer.status === "starting"
                              ? formatUptime(activeServer.startedAt, nowMs)
                              : "Offline"}
                          </span>

                          <span className="text-[11px] text-zinc-400">
                            Heap {(activeServer.ramMb / 1024).toFixed(1)} GB
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Power Controls */}
                    <div className="flex flex-wrap items-center gap-2">
                      {(activeServer.status === "crashed" ||
                        Boolean(activeServer.installError)) && (
                        <button
                          type="button"
                          onClick={() => setCrashModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#1BD96A]/45 bg-[#1BD96A]/20 px-3.5 py-2 font-display text-xs font-bold text-[#6EE7A8] shadow-lg shadow-[#1BD96A]/15 transition hover:bg-[#1BD96A]/30"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          Inspect Crash
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={
                          powerBusy !== null ||
                          startGuardrailBlocked ||
                          activeServer.status === "running" ||
                          activeServer.status === "starting" ||
                          activeServer.status === "installing" ||
                          activeServer.status === "stopping"
                        }
                        onClick={() => void handlePower("start")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1BD96A] px-4 py-2 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {powerBusy === "start" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                        Start
                      </button>

                      <button
                        type="button"
                        disabled={
                          powerBusy !== null ||
                          (activeServer.status !== "running" &&
                            activeServer.status !== "starting")
                        }
                        onClick={() => void handlePower("stop")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3.5 py-2 font-display text-xs font-semibold text-zinc-100 transition hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {powerBusy === "stop" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Square className="h-3.5 w-3.5 fill-current" />
                        )}
                        Stop
                      </button>

                      <button
                        type="button"
                        disabled={
                          powerBusy !== null ||
                          activeServer.status === "installing" ||
                          activeServer.status === "stopping"
                        }
                        onClick={() => void handlePower("restart")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3.5 py-2 font-display text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <RotateCw
                          className={`h-3.5 w-3.5 ${
                            powerBusy === "restart" ? "animate-spin" : ""
                          }`}
                        />
                        Restart
                      </button>

                      <button
                        type="button"
                        disabled={
                          powerBusy !== null ||
                          activeServer.status === "stopped" ||
                          activeServer.status === "crashed"
                        }
                        onClick={() => void handlePower("kill")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/15 px-3.5 py-2 font-display text-xs font-semibold text-red-200 transition hover:bg-red-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Skull className="h-3.5 w-3.5" />
                        Kill
                      </button>
                    </div>
                  </div>

                  {/* Crash Alert Banner */}
                  {(activeServer.status === "crashed" ||
                    Boolean(activeServer.installError)) && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/15 px-4 py-3 text-xs text-red-100">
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
                    <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-100">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <span>
                        <strong>RAM Guardrail Active:</strong> Starting this instance (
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
                    <div className="mt-4 rounded-xl border border-red-500/35 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200">
                      {powerError}
                    </div>
                  )}
                </GlassSurface>

                {/* Tab Content */}
                {activeTab === "console" && (
                  <ConsoleTab
                    server={activeServer}
                    onStatusSync={handleStatusSync}
                    onPlayersSync={handlePlayersSync}
                  />
                )}

                {activeTab === "mods" && <ModsTab server={activeServer} />}

                {activeTab === "config" && <ConfigTab server={activeServer} />}

                {activeTab === "settings" && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <GlassSurface className="p-5">
                      <h3 className="font-display text-sm font-bold text-white">
                        Memory Allocation (ARM64 Aikar G1GC)
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">
                        Adjust JVM heap size when the server is offline.
                      </p>

                      <div className="mt-4">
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
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setIdentityModalOpen(true)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-2 font-display text-xs font-semibold text-zinc-200 transition hover:border-[#1BD96A]/40 hover:text-white"
                            >
                              <Camera className="h-3.5 w-3.5 text-[#1BD96A]" />
                              Logo &amp; MOTD
                            </button>
                            <button
                              type="button"
                              onClick={() => setCrashModalOpen(true)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-2 font-display text-xs font-semibold text-zinc-200 transition hover:border-[#1BD96A]/40 hover:text-[#6EE7A8]"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-[#1BD96A]" />
                              Inspect Logs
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
                    </GlassSurface>

                    <GlassSurface
                      className="border-red-500/25 p-5"
                      spotlightColor="rgba(239, 68, 68, 0.16)"
                    >
                      <h3 className="font-display text-sm font-bold text-red-300">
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
                          className="mt-5 inline-flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2 font-display text-xs font-semibold text-red-200 transition hover:bg-red-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Server
                        </button>
                      ) : (
                        <div className="mt-4 space-y-3 rounded-xl border border-red-500/35 bg-red-950/30 p-3.5">
                          <p className="text-xs text-red-200">
                            Confirm permanent deletion of{" "}
                            <strong>{activeServer.name}</strong>? This cannot be undone.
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
                              className="rounded-xl border border-white/10 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/5"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </GlassSurface>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>

      <CreateServerModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        system={system}
        existingServers={servers}
        onCreated={(srv) => {
          setServers((prev) => [...prev, srv]);
          setSelectedId(srv.id);
          setActiveTab("console");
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
    </ClickSpark>
  );
}
