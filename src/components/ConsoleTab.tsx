"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Ban,
  Crown,
  Eraser,
  RefreshCw,
  Send,
  Terminal,
  UserMinus,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { ConsoleLogEntry, McServer, ServerStatus } from "@/lib/types";

function getLogLineClass(line: string): string {
  if (/\[mc-agent ERROR\]|ERROR|Exception|FATAL/i.test(line)) {
    return "text-red-400";
  }
  if (/\[mc-agent WARN\]|WARN/i.test(line)) {
    return "text-amber-300";
  }
  if (line.startsWith("> ")) {
    return "text-sky-300 font-medium";
  }
  if (line.startsWith("[mc-agent]")) {
    return "text-emerald-300";
  }
  return "text-zinc-300";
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

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Terminal Area */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-[#232A38] bg-[#0B0D11] lg:col-span-9">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232A38] bg-[#12161D] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-amber-400" />
            <span className="font-mono text-xs font-medium text-zinc-200">
              Live Stream Console
            </span>
            {wsState === "connected" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-400">
                <Wifi className="h-3 w-3" />
                WSS Connected
              </span>
            ) : wsState === "connecting" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                Connecting...
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 font-mono text-[10px] text-red-400">
                <WifiOff className="h-3 w-3" />
                Reconnecting
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 font-mono text-[11px] text-zinc-400">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="rounded border-[#232A38] bg-[#0B0D11] accent-amber-500"
              />
              Auto-scroll
            </label>
            <button
              type="button"
              onClick={() => setLogs([])}
              className="inline-flex items-center gap-1 rounded border border-[#232A38] bg-[#181D27] px-2 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-zinc-600"
            >
              <Eraser className="h-3 w-3" />
              Clear
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="h-[430px] overflow-y-auto p-4 font-mono text-xs leading-relaxed"
        >
          {logs.length === 0 ? (
            <div className="flex h-full items-center justify-center text-zinc-600">
              {server.status === "stopped"
                ? "Server is offline. Start the server to stream console logs."
                : "Waiting for console output..."}
            </div>
          ) : (
            logs.map((entry, i) => (
              <div key={`${entry.timestamp}-${i}`} className="whitespace-pre-wrap break-words py-0.5">
                <span className="mr-2 select-none text-zinc-600">
                  {entry.timestamp.slice(11, 19)}
                </span>
                <span className={getLogLineClass(entry.line)}>{entry.line}</span>
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendCommandText(command);
          }}
          className="flex items-center gap-2 border-t border-[#232A38] bg-[#12161D] p-2.5"
        >
          <span className="pl-2 font-mono text-sm font-bold text-amber-400">&gt;</span>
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
            className="flex-1 bg-transparent px-1 py-1.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!canSendCommands || !command.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 font-mono text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </div>

      {/* Online Players Sidebar */}
      <div className="flex flex-col rounded-xl border border-[#232A38] bg-[#12161D] lg:col-span-3">
        <div className="flex items-center justify-between border-b border-[#232A38] px-4 py-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              Online Players
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-[#181D27] px-2 py-0.5 font-mono text-xs tabular-nums text-zinc-300">
              {server.players.length}
            </span>
            {canSendCommands && (
              <button
                type="button"
                onClick={() => void sendCommandText("list")}
                title="Sync via /list"
                className="rounded p-1 text-zinc-400 transition hover:bg-[#181D27] hover:text-zinc-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {server.players.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#232A38] px-3 py-8 text-center text-xs text-zinc-500">
              No players currently online.
            </div>
          ) : (
            server.players.map((player) => (
              <div
                key={player}
                className="rounded-lg border border-[#232A38] bg-[#0B0D11] p-2.5"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-zinc-100">
                    {player}
                  </span>
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => void handlePlayerAction(player, "op")}
                    className="inline-flex items-center justify-center gap-1 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-1 font-mono text-[10px] text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
                  >
                    <Crown className="h-3 w-3" />
                    OP
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => void handlePlayerAction(player, "kick")}
                    className="inline-flex items-center justify-center gap-1 rounded border border-[#232A38] bg-[#181D27] px-1.5 py-1 font-mono text-[10px] text-zinc-300 transition hover:border-zinc-500 disabled:opacity-50"
                  >
                    <UserMinus className="h-3 w-3" />
                    Kick
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => void handlePlayerAction(player, "ban")}
                    className="inline-flex items-center justify-center gap-1 rounded border border-red-500/30 bg-red-500/10 px-1.5 py-1 font-mono text-[10px] text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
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
          <div className="border-t border-[#232A38] px-3 py-2 font-mono text-[11px] text-zinc-400">
            {actionMsg}
          </div>
        )}
      </div>
    </div>
  );
}
