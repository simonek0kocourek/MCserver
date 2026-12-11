"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  LogOut,
  Package,
  Play,
  Plus,
  RotateCw,
  Server,
  Settings,
  Skull,
  Sliders,
  Square,
  Terminal,
  Trash2,
} from "lucide-react";
import ConfigTab from "@/components/ConfigTab";
import ConsoleTab from "@/components/ConsoleTab";
import CreateServerModal from "@/components/CreateServerModal";
import ModsTab from "@/components/ModsTab";
import TelemetryStrip from "@/components/TelemetryStrip";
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
    dot: "bg-emerald-400",
    text: "text-emerald-300",
    bg: "bg-emerald-500/10 border-emerald-500/30",
    label: "Online",
  },
  starting: {
    dot: "bg-amber-400 animate-pulse",
    text: "text-amber-300",
    bg: "bg-amber-500/10 border-amber-500/30",
    label: "Starting",
  },
  installing: {
    dot: "bg-sky-400 animate-pulse",
    text: "text-sky-300",
    bg: "bg-sky-500/10 border-sky-500/30",
    label: "Installing",
  },
  stopping: {
    dot: "bg-amber-400 animate-pulse",
    text: "text-amber-300",
    bg: "bg-amber-500/10 border-amber-500/30",
    label: "Stopping",
  },
  stopped: {
    dot: "bg-zinc-500",
    text: "text-zinc-400",
    bg: "bg-zinc-800/60 border-[#232A38]",
    label: "Offline",
  },
  crashed: {
    dot: "bg-red-400",
    text: "text-red-300",
    bg: "bg-red-500/10 border-red-500/30",
    label: "Crashed",
  },
};

export default function DashboardClient() {
  const router = useRouter();
  const [system, setSystem] = useState<SystemTelemetry | null>(null);
  const [servers, setServers] = useState<McServer[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>("console");
  const [agentError, setAgentError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [powerBusy, setPowerBusy] = useState<string | null>(null);
  const [powerError, setPowerError] = useState<string | null>(null);

  const [editRamMb, setEditRamMb] = useState<number>(4096);
  const [savingRam, setSavingRam] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

  return (
    <div className="min-h-screen bg-[#0B0D11] text-zinc-100">
      {/* Top Bar */}
      <header className="border-b border-[#232A38] bg-[#12161D]/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Server className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-base font-bold tracking-tight text-zinc-100">
                  MC Host Control
                </h1>
                <span className="rounded border border-[#232A38] bg-[#181D27] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                  {system?.hostname || "mc-host"} &middot; eu-frankfurt-1
                </span>
              </div>
              <p className="font-mono text-[11px] text-zinc-500">
                play.sim0nek.com &bull; api.sim0nek.com
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 font-display text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" />
              New Server
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A38] bg-[#181D27] px-3 py-2 font-mono text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-4 py-5 sm:px-6">
        <TelemetryStrip system={system} agentError={agentError} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Server Rack Switcher */}
          <aside className="space-y-2.5 lg:col-span-3">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                Instances ({servers.length})
              </span>
            </div>

            {servers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#232A38] bg-[#12161D] p-6 text-center">
                <Server className="mx-auto mb-2.5 h-7 w-7 text-zinc-600" />
                <p className="font-display text-sm font-medium text-zinc-200">
                  No Minecraft servers yet
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Deploy Paper, Fabric, NeoForge, or Vanilla onto your 24 GB Oracle
                  node.
                </p>
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 font-display text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create First Server
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {servers.map((srv) => {
                  const selected = srv.id === activeServer?.id;
                  const st = STATUS_STYLE[srv.status] || STATUS_STYLE.stopped;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => setSelectedId(srv.id)}
                      className={`w-full rounded-xl border p-3.5 text-left transition ${
                        selected
                          ? "border-amber-500/70 bg-[#181D27] shadow-lg shadow-black/30"
                          : "border-[#232A38] bg-[#12161D] hover:border-zinc-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-display text-sm font-semibold text-zinc-100">
                          {srv.name}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10px] ${st.bg} ${st.text}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                          {st.label}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-zinc-400">
                        <span className="uppercase">
                          {srv.software} {srv.mcVersion}
                        </span>
                        <span className="tabular-nums">
                          {(srv.ramMb / 1024).toFixed(1)}G &bull; :{srv.port}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Active Server Panel */}
          <section className="space-y-4 lg:col-span-9">
            {!activeServer ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-[#232A38] bg-[#12161D] p-8 text-center">
                <Server className="mb-3 h-10 w-10 text-zinc-700" />
                <h2 className="font-display text-lg font-semibold text-zinc-200">
                  Select or Create a Server Instance
                </h2>
                <p className="mt-1 max-w-md text-sm text-zinc-500">
                  Manage server power, stream real-time console logs over WSS, install
                  Modrinth mods &amp; plugins, and edit configs.
                </p>
              </div>
            ) : (
              <>
                {/* Server Header + Power Controls */}
                <div className="rounded-xl border border-[#232A38] bg-[#12161D] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-display text-xl font-bold text-zinc-100">
                          {activeServer.name}
                        </h2>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs ${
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
                        <span className="rounded border border-[#232A38] bg-[#181D27] px-2 py-0.5 font-mono text-xs uppercase text-zinc-300">
                          {activeServer.software} {activeServer.mcVersion}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-400">
                        <button
                          type="button"
                          onClick={() => void handleCopyAddress(activeServer)}
                          className="inline-flex items-center gap-2 rounded-lg border border-[#232A38] bg-[#0B0D11] px-3 py-1.5 text-zinc-200 transition hover:border-amber-500/60"
                        >
                          <span>{activeServer.address}</span>
                          {copiedId === activeServer.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-zinc-400" />
                          )}
                        </button>
                        <span>
                          Heap: {(activeServer.ramMb / 1024).toFixed(1)} GB
                        </span>
                        {activeServer.buildInfo && (
                          <span className="text-zinc-500">
                            {activeServer.buildInfo}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Power Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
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
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 font-display text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A38] bg-[#181D27] px-3.5 py-2 font-display text-xs font-semibold text-zinc-200 transition hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 font-display text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-40"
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 font-display text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Skull className="h-3.5 w-3.5" />
                        Force Kill
                      </button>
                    </div>
                  </div>

                  {startGuardrailBlocked && system && (
                    <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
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
                        {(system.memory.maxAllocatableRamMb / 1024).toFixed(1)} GiB cap
                        (2.0 GiB is locked for Ubuntu OS). Stop another server or lower
                        this server&apos;s RAM in Settings.
                      </span>
                    </div>
                  )}

                  {powerError && (
                    <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                      {powerError}
                    </div>
                  )}
                </div>

                {/* Workspace Navigation Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-[#232A38] pb-2">
                  {[
                    { id: "console" as const, label: "Console & Players", icon: Terminal },
                    {
                      id: "mods" as const,
                      label:
                        activeServer.software === "paper"
                          ? "Modrinth Plugins"
                          : "Modrinth Mods",
                      icon: Package,
                    },
                    {
                      id: "config" as const,
                      label: "Config & Whitelist",
                      icon: Sliders,
                    },
                    { id: "settings" as const, label: "Instance Settings", icon: Settings },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 font-display text-xs font-semibold transition ${
                          active
                            ? "border border-amber-500/40 bg-amber-500/10 text-amber-300"
                            : "border border-transparent text-zinc-400 hover:bg-[#12161D] hover:text-zinc-200"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Tab Panels */}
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
                    <div className="rounded-xl border border-[#232A38] bg-[#12161D] p-5">
                      <h3 className="font-display text-sm font-semibold text-zinc-100">
                        Memory Allocation (ARM64 Aikar G1GC)
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">
                        Adjust JVM heap size when the server is offline.
                      </p>

                      <div className="mt-4">
                        <div className="mb-2 flex items-center justify-between font-mono text-xs">
                          <span className="text-zinc-400">Allocated Heap</span>
                          <span className="font-semibold text-amber-400">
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
                          className="rack-slider w-full disabled:opacity-40"
                        />
                        <div className="mt-4 flex justify-end">
                          <button
                            type="button"
                            disabled={
                              savingRam ||
                              editRamMb === activeServer.ramMb ||
                              (activeServer.status !== "stopped" &&
                                activeServer.status !== "crashed")
                            }
                            onClick={() => void handleSaveRam()}
                            className="rounded-lg bg-amber-500 px-4 py-2 font-display text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-40"
                          >
                            {savingRam ? "Saving..." : "Update RAM"}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-red-500/30 bg-[#12161D] p-5">
                      <h3 className="font-display text-sm font-semibold text-red-300">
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
                          className="mt-5 inline-flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 font-display text-xs font-semibold text-red-300 transition hover:bg-red-500/20"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Server
                        </button>
                      ) : (
                        <div className="mt-4 space-y-3 rounded-lg border border-red-500/30 bg-red-950/20 p-3">
                          <p className="text-xs text-red-200">
                            Confirm permanent deletion of{" "}
                            <strong>{activeServer.name}</strong>? This cannot be undone.
                          </p>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={deleting}
                              onClick={() => void handleDeleteServer()}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 font-display text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
                            >
                              {deleting ? "Deleting..." : "Yes, Delete Permanently"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(false)}
                              className="rounded-lg border border-[#232A38] px-3 py-1.5 text-xs text-zinc-300 hover:bg-[#181D27]"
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
          </section>
        </div>
      </main>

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
    </div>
  );
}
