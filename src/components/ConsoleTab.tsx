"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Crown,
  Eraser,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Send,
  Terminal,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import AnimatedContent from "@/components/reactbits/AnimatedContent";
import GlassSurface from "@/components/reactbits/GlassSurface";
import type { ConsoleLogEntry, McServer, ServerStatus } from "@/lib/types";

type LogLevelFilter = "all" | "error" | "warn" | "info";

const QUICK_COMMANDS = [
  { label: "save-all", cmd: "save-all" },
  { label: "list", cmd: "list" },
  { label: "day", cmd: "time set day" },
  { label: "clear weather", cmd: "weather clear" },
];

function classifyLog(line: string): "error" | "warn" | "info" {
  if (/\[mc-agent ERROR\]|ERROR|Exception|FATAL/i.test(line)) return "error";
  if (/\[mc-agent WARN\]|WARN/i.test(line)) return "warn";
  return "info";
}

function getLogLineClass(line: string): string {
  const lvl = classifyLog(line);
  if (lvl === "error") return "text-red-400";
  if (lvl === "warn") return "text-amber-300";
  if (line.startsWith("> ")) return "text-[#6EE7A8] font-medium";
  if (line.startsWith("[mc-agent]")) return "text-[#1BD96A]";
  return "text-zinc-200";
}

export default function ConsoleTab({
  server,
  onStatusSync,
  onPlayersSync,
}: {
  server: McServer;
  onStatusSync: (serverId: string, status: ServerStatus) => void;
  onPlayersSync: (serverId: string, players: string[]) => void;
}) {
  const [logs, setLogs] = useState<ConsoleLogEntry[]>([]);
  const [wsState, setWsState] = useState<"connecting" | "connected" | "disconnected">(
    "connecting"
  );
  const [command, setCommand] = useState("");
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [autoScroll, setAutoScroll] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState<LogLevelFilter>("all");
  const [expanded, setExpanded] = useState(false);

  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connectWs = useCallback(async () => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    setWsState("connecting");
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/ws-token`,
        { cache: "no-store" }
      );
      if (!res.ok) throw new Error("Failed to get console token");
      const { wsUrl } = (await res.json()) as { wsUrl: string };

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsState("connected");
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            history?: ConsoleLogEntry[];
            line?: string;
            timestamp?: string;
            status?: ServerStatus;
            players?: string[];
          };
          if (msg.type === "init") {
            setLogs(msg.history || []);
            if (msg.status) onStatusSync(server.id, msg.status);
            if (msg.players) onPlayersSync(server.id, msg.players);
          } else if (msg.type === "log" && msg.line) {
            setLogs((prev) => {
              const next = [
                ...prev,
                { timestamp: msg.timestamp || new Date().toISOString(), line: msg.line! },
              ];
              return next.length > 1000 ? next.slice(-1000) : next;
            });
          } else if (msg.type === "status" && msg.status) {
            onStatusSync(server.id, msg.status);
          } else if (msg.type === "players" && msg.players) {
            onPlayersSync(server.id, msg.players);
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        setWsState("disconnected");
        wsRef.current = null;
        reconnectTimerRef.current = setTimeout(() => {
          void connectWs();
        }, 3000);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      setWsState("disconnected");
      reconnectTimerRef.current = setTimeout(() => {
        void connectWs();
      }, 4000);
    }
  }, [server.id, onStatusSync, onPlayersSync]);

  useEffect(() => {
    setLogs([]);
    void connectWs();
    return () => {
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connectWs]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (levelFilter !== "all" && classifyLog(entry.line) !== levelFilter) {
        return false;
      }
      if (q && !entry.line.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [logs, searchQuery, levelFilter]);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [filteredLogs, autoScroll]);

  async function sendCommandText(cmdText: string) {
    const trimmed = cmdText.trim();
    if (!trimmed) return;
    setActionMsg(null);
    setCmdHistory((prev) => [trimmed, ...prev.filter((c) => c !== trimmed)].slice(0, 30));
    setHistoryIndex(-1);
    setCommand("");

    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/command`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command: trimmed }),
        }
      );
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setActionMsg(data.error || "Failed to send command");
      }
    } catch {
      setActionMsg("Network error sending command");
    }
  }

  async function handlePlayerAction(player: string, action: "op" | "kick" | "ban") {
    setActionBusy(`${player}:${action}`);
    setActionMsg(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/players`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ player, action }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setActionMsg(data.error || `Failed to ${action} ${player}`);
      } else {
        setActionMsg(`Executed /${action} ${player}`);
      }
    } finally {
      setActionBusy(null);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (cmdHistory.length === 0) return;
      const next = Math.min(cmdHistory.length - 1, historyIndex + 1);
      setHistoryIndex(next);
      setCommand(cmdHistory[next]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIndex <= 0) {
        setHistoryIndex(-1);
        setCommand("");
      } else {
        const next = historyIndex - 1;
        setHistoryIndex(next);
        setCommand(cmdHistory[next]);
      }
    }
  }

  const canSendCommands = server.status === "running" || server.status === "starting";

  return (
    <AnimatedContent
      className={
        expanded
          ? "fixed inset-4 z-40 grid grid-cols-1 gap-4 lg:grid-cols-12"
          : "grid grid-cols-1 gap-4 lg:grid-cols-12"
      }
    >
      {/* Liquid Glass Terminal Window */}
      <GlassSurface
        interactive={false}
        className={`flex flex-col ${expanded ? "lg:col-span-9" : "lg:col-span-9"}`}
      >
        {/* Top Search & Toolbar (Modrinth Hosting Style) */}
        <div className="space-y-2.5 border-b border-white/[0.08] bg-black/25 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <Terminal className="h-4 w-4 text-[#1BD96A]" />
              <span className="font-display text-sm font-bold text-white">
                Console
              </span>
              {wsState === "connected" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1BD96A]/30 bg-[#1BD96A]/15 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#6EE7A8]">
                  <Wifi className="h-3 w-3" />
                  Live WSS
                </span>
              ) : wsState === "connecting" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] text-amber-300">
                  Connecting...
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 font-mono text-[10px] text-red-400">
                  <WifiOff className="h-3 w-3" />
                  Reconnecting
                </span>
              )}
            </div>

            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search logs..."
                className="w-full rounded-xl border border-white/[0.08] bg-black/40 py-1.5 pl-8 pr-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#1BD96A]/60 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Log Level Filter Pills */}
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "error", label: "Error" },
                  { id: "warn", label: "Warn" },
                  { id: "info", label: "Info" },
                ] as const
              ).map((pill) => {
                const active = levelFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setLevelFilter(pill.id)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                      active
                        ? "bg-[#1BD96A]/20 text-[#6EE7A8] ring-1 ring-[#1BD96A]/40"
                        : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            {/* Quick Commands & Utilities */}
            <div className="flex flex-wrap items-center gap-1.5">
              {canSendCommands &&
                QUICK_COMMANDS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => void sendCommandText(chip.cmd)}
                    className="hidden rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 font-mono text-[10px] text-zinc-300 transition hover:border-[#1BD96A]/40 hover:text-[#6EE7A8] sm:inline-flex"
                  >
                    /{chip.label}
                  </button>
                ))}

              <label className="ml-1 flex cursor-pointer items-center gap-1.5 font-mono text-[11px] text-zinc-400">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="rounded border-white/10 bg-black/50 accent-[#1BD96A]"
                />
                Tail
              </label>

              <button
                type="button"
                onClick={() => setLogs([])}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-white/20 hover:text-white"
              >
                <Eraser className="h-3 w-3" />
                Clear
              </button>

              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-white/20 hover:text-white"
              >
                {expanded ? (
                  <Minimize2 className="h-3 w-3" />
                ) : (
                  <Maximize2 className="h-3 w-3" />
                )}
                {expanded ? "Restore" : "Expand"}
              </button>
            </div>
          </div>
        </div>

        {/* Log Output Stream */}
        <div
          ref={scrollRef}
          className={`overflow-y-auto bg-[#0B0D12]/80 p-4 font-mono text-xs leading-relaxed ${
            expanded
              ? "h-[calc(100vh-200px)]"
              : "h-[calc(100vh-420px)] min-h-[420px]"
          }`}
        >
          {filteredLogs.length === 0 ? (
            <div className="flex h-full items-center justify-center text-zinc-500">
              {server.status === "stopped"
                ? "Server is offline. Start the server to stream console logs."
                : searchQuery || levelFilter !== "all"
                  ? "No log lines match the current filter."
                  : "Waiting for console output..."}
            </div>
          ) : (
            filteredLogs.map((entry, i) => (
              <div
                key={`${entry.timestamp}-${i}`}
                className="whitespace-pre-wrap break-words py-0.5"
              >
                <span className="mr-2.5 select-none text-zinc-600">
                  {entry.timestamp.slice(11, 19)}
                </span>
                <span className={getLogLineClass(entry.line)}>{entry.line}</span>
              </div>
            ))
          )}
        </div>

        {/* Command Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendCommandText(command);
          }}
          className="flex items-center gap-2 border-t border-white/[0.08] bg-black/35 p-3"
        >
          <span className="pl-2 font-mono text-sm font-bold text-[#1BD96A]">
            &gt;
          </span>
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!canSendCommands}
            placeholder={
              canSendCommands
                ? "Type a command (e.g. /op Steve, /whitelist add Alex, say Hello)..."
                : "Start the server to send console commands"
            }
            className="flex-1 bg-transparent px-1 py-1.5 font-mono text-xs text-white placeholder:text-zinc-500 focus:outline-none disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!canSendCommands || !command.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1BD96A] px-3.5 py-2 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </GlassSurface>

      {/* Online Players Liquid Glass Card */}
      <GlassSurface className="flex flex-col lg:col-span-3">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#1BD96A]" />
            <h3 className="font-display text-sm font-bold text-white">
              Online Players
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-white/[0.08] bg-black/40 px-2.5 py-0.5 font-mono text-xs tabular-nums text-zinc-200">
              {server.players.length}
            </span>
            {canSendCommands && (
              <button
                type="button"
                onClick={() => void sendCommandText("list")}
                title="Sync via /list"
                className="rounded-lg p-1 text-zinc-400 transition hover:bg-white/10 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
          {server.players.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.1] px-3 py-10 text-center text-xs text-zinc-500">
              No players currently online.
            </div>
          ) : (
            server.players.map((player) => (
              <div
                key={player}
                className="rounded-xl border border-white/[0.08] bg-black/35 p-3"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-white">
                    {player}
                  </span>
                  <span className="h-2 w-2 rounded-full bg-[#1BD96A] shadow-[0_0_8px_#1BD96A]" />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => void handlePlayerAction(player, "op")}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#1BD96A]/30 bg-[#1BD96A]/15 px-1.5 py-1 font-mono text-[10px] text-[#6EE7A8] transition hover:bg-[#1BD96A]/25 disabled:opacity-50"
                  >
                    <Crown className="h-3 w-3" />
                    OP
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => void handlePlayerAction(player, "kick")}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/[0.1] bg-white/[0.05] px-1.5 py-1 font-mono text-[10px] text-zinc-200 transition hover:bg-white/[0.1] disabled:opacity-50"
                  >
                    <UserMinus className="h-3 w-3" />
                    Kick
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => void handlePlayerAction(player, "ban")}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-500/30 bg-red-500/15 px-1.5 py-1 font-mono text-[10px] text-red-300 transition hover:bg-red-500/25 disabled:opacity-50"
                  >
                    <Ban className="h-3 w-3" />
                    Ban
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {actionMsg && (
          <div className="border-t border-white/[0.08] px-3.5 py-2.5 font-mono text-[11px] text-zinc-400">
            {actionMsg}
          </div>
        )}
      </GlassSurface>
    </AnimatedContent>
  );
}
