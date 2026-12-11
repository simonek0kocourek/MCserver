"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Eraser,
  Maximize2,
  Minimize2,
  Search,
  Send,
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

interface ParsedLogLine {
  time: string;
  level: "ERROR" | "WARN" | "AGENT" | "CMD" | "INFO";
  source: string | null;
  message: string;
}

function parseLogEntry(entry: ConsoleLogEntry): ParsedLogLine {
  const fallbackTime = entry.timestamp.slice(11, 19);
  const raw = entry.line.trimEnd();

  if (raw.startsWith("> ")) {
    return {
      time: fallbackTime,
      level: "CMD",
      source: null,
      message: raw.slice(2),
    };
  }

  if (raw.startsWith("[mc-agent")) {
    const isErr = /ERROR/i.test(raw);
    const isWarn = /WARN/i.test(raw);
    const msg = raw.replace(/^\[mc-agent(?:\s+\w+)?\]\s*/i, "");
    return {
      time: fallbackTime,
      level: isErr ? "ERROR" : isWarn ? "WARN" : "AGENT",
      source: "agent",
      message: msg,
    };
  }

  // Standard Minecraft / Paper / Fabric / NeoForge format:
  // [17:44:10] [Server thread/WARN] [minecraft/ServerGamePacketListenerImpl]: message
  const mcMatch = raw.match(
    /^\[(\d{2}:\d{2}:\d{2})(?:\.\d+)?\]\s+\[([^\]]+)\](?:\s+\[([^\]]+)\])?:\s*(.*)$/
  );
  if (mcMatch) {
    const [, time, threadAndLevel, classTag, msg] = mcMatch;
    const upper = threadAndLevel.toUpperCase();
    const level: ParsedLogLine["level"] =
      upper.includes("ERROR") || upper.includes("FATAL")
        ? "ERROR"
        : upper.includes("WARN")
          ? "WARN"
          : "INFO";

    let cleanSource: string | null = null;
    if (classTag) {
      const lastSeg = classTag.split("/").pop() || classTag;
      cleanSource = lastSeg.length > 26 ? lastSeg.slice(0, 24) + "…" : lastSeg;
    }
    return { time, level, source: cleanSource, message: msg };
  }

  const lower = raw.toLowerCase();
  const level: ParsedLogLine["level"] =
    lower.includes("error") || lower.includes("exception") || lower.includes("fatal")
      ? "ERROR"
      : lower.includes("warn")
        ? "WARN"
        : "INFO";

  return { time: fallbackTime, level, source: null, message: raw };
}

function matchesLevelFilter(
  level: ParsedLogLine["level"],
  filter: LogLevelFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "error") return level === "ERROR";
  if (filter === "warn") return level === "WARN";
  return level === "INFO" || level === "AGENT" || level === "CMD";
}

const LEVEL_BADGE: Record<ParsedLogLine["level"], string> = {
  INFO: "bg-white/[0.06] text-zinc-400",
  WARN: "bg-amber-500/15 text-amber-300",
  ERROR: "bg-red-500/20 text-red-300",
  AGENT: "bg-[#1BD96A]/15 text-[#6EE7A8]",
  CMD: "bg-sky-500/15 text-sky-300",
};

const MESSAGE_COLOR: Record<ParsedLogLine["level"], string> = {
  INFO: "text-zinc-200",
  WARN: "text-amber-100/90",
  ERROR: "text-red-300",
  AGENT: "text-[#A7F3D0]",
  CMD: "text-sky-200 font-medium",
};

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
  const [cmdError, setCmdError] = useState<string | null>(null);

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

      ws.onopen = () => setWsState("connected");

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
        } catch {}
      };

      ws.onclose = () => {
        setWsState("disconnected");
        wsRef.current = null;
        reconnectTimerRef.current = setTimeout(() => {
          void connectWs();
        }, 3000);
      };

      ws.onerror = () => ws.close();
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

  const parsedAndFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs
      .map((entry) => ({ raw: entry, parsed: parseLogEntry(entry) }))
      .filter(({ raw, parsed }) => {
        if (!matchesLevelFilter(parsed.level, levelFilter)) return false;
        if (q && !raw.line.toLowerCase().includes(q)) return false;
        return true;
      });
  }, [logs, searchQuery, levelFilter]);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [parsedAndFiltered, autoScroll]);

  async function sendCommandText(cmdText: string) {
    const trimmed = cmdText.trim();
    if (!trimmed) return;
    setCmdError(null);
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
        setCmdError(data.error || "Failed to send command");
      }
    } catch {
      setCmdError("Network error sending command");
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
    <AnimatedContent className={expanded ? "fixed inset-4 z-40" : ""}>
      <GlassSurface interactive={false} className="flex h-full flex-col">
        {/* Clean Modrinth Console Header */}
        <div className="space-y-3 border-b border-white/[0.06] px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h3 className="font-display text-lg font-bold text-white">
                Console
              </h3>
              <span
                title={`WebSocket: ${wsState}`}
                className={`h-2.5 w-2.5 rounded-full ${
                  wsState === "connected"
                    ? "bg-[#1BD96A] shadow-[0_0_8px_#1BD96A]"
                    : wsState === "connecting"
                      ? "bg-amber-400 animate-pulse"
                      : "bg-red-400"
                }`}
              />
            </div>

            <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search logs..."
                className="w-full rounded-xl bg-black/35 py-2 pl-9 pr-3 font-mono text-xs text-zinc-100 placeholder:text-zinc-500 focus:bg-black/50 focus:outline-none focus:ring-1 focus:ring-[#1BD96A]/50"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Soft-filled Level Filter Tabs (Zero Outlines) */}
            <div className="inline-flex items-center gap-1 rounded-xl bg-black/30 p-1">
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
                    className={`rounded-lg px-3 py-1 font-display text-xs font-semibold transition ${
                      active
                        ? "bg-[#1BD96A]/20 text-[#6EE7A8]"
                        : "text-zinc-400 hover:text-zinc-100"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {canSendCommands &&
                QUICK_COMMANDS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => void sendCommandText(chip.cmd)}
                    className="hidden rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 transition hover:bg-[#1BD96A]/15 hover:text-[#6EE7A8] sm:inline-flex"
                  >
                    /{chip.label}
                  </button>
                ))}

              <label className="ml-1 flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/[0.04] px-2.5 py-1.5 font-mono text-[11px] text-zinc-400 hover:text-zinc-200">
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="rounded bg-black/50 accent-[#1BD96A]"
                />
                Auto-scroll
              </label>

              <button
                type="button"
                onClick={() => setLogs([])}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 transition hover:bg-white/[0.1] hover:text-white"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear
              </button>

              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 transition hover:bg-white/[0.1] hover:text-white"
              >
                {expanded ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                {expanded ? "Exit" : "Expand"}
              </button>
            </div>
          </div>
        </div>

        {/* Super Clean Formatted Monospace Stream */}
        <div
          ref={scrollRef}
          className={`overflow-y-auto bg-[#0A0C10]/75 px-5 py-3 font-mono text-[12.5px] leading-6 ${
            expanded
              ? "h-[calc(100vh-205px)]"
              : "h-[calc(100vh-445px)] min-h-[430px]"
          }`}
        >
          {parsedAndFiltered.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-zinc-500">
              {server.status === "stopped"
                ? "Server is offline. Click Start to view live console output."
                : searchQuery || levelFilter !== "all"
                  ? "No log lines match the current filter."
                  : "Waiting for console output..."}
            </div>
          ) : (
            <div className="space-y-0.5">
              {parsedAndFiltered.map(({ parsed }, i) => (
                <div
                  key={`${parsed.time}-${i}`}
                  className="group flex items-baseline gap-2.5 rounded px-1.5 py-0.5 hover:bg-white/[0.03]"
                >
                  <span className="shrink-0 select-none text-[11px] tabular-nums text-zinc-600">
                    {parsed.time}
                  </span>
                  <span
                    className={`w-12 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-semibold tracking-wide ${
                      LEVEL_BADGE[parsed.level]
                    }`}
                  >
                    {parsed.level}
                  </span>
                  {parsed.source && (
                    <span className="hidden shrink-0 text-[11px] text-zinc-500 xl:inline">
                      {parsed.source}
                    </span>
                  )}
                  <span
                    className={`min-w-0 flex-1 whitespace-pre-wrap break-words ${
                      MESSAGE_COLOR[parsed.level]
                    }`}
                  >
                    {parsed.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {cmdError && (
          <div className="bg-red-500/15 px-5 py-2 font-mono text-xs text-red-200">
            {cmdError}
          </div>
        )}

        {/* Command Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendCommandText(command);
          }}
          className="flex items-center gap-3 border-t border-white/[0.06] bg-black/35 px-4 py-3"
        >
          <span className="pl-1 font-mono text-sm font-bold text-[#1BD96A]">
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
            className="flex-1 bg-transparent py-1 font-mono text-xs text-white placeholder:text-zinc-500 focus:outline-none disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!canSendCommands || !command.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1BD96A] px-4 py-2 font-display text-xs font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </GlassSurface>
    </AnimatedContent>
  );
}
