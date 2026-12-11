"use client";

import { useCallback, useEffect, useState } from "react";
import { Code2, Loader2, Save, Shield, Sliders, Trash2, UserPlus } from "lucide-react";
import type { McServer, WhitelistEntry } from "@/lib/types";

const KNOWN_FIELDS: {
  key: string;
  label: string;
  type: "text" | "number" | "boolean" | "select";
  options?: string[];
  desc?: string;
}[] = [
  { key: "motd", label: "MOTD", type: "text", desc: "Server list message" },
  {
    key: "gamemode",
    label: "Gamemode",
    type: "select",
    options: ["survival", "creative", "adventure", "spectator"],
  },
  {
    key: "difficulty",
    label: "Difficulty",
    type: "select",
    options: ["peaceful", "easy", "normal", "hard"],
  },
  { key: "max-players", label: "Max Players", type: "number" },
  { key: "view-distance", label: "View Distance (Chunks)", type: "number" },
  { key: "simulation-distance", label: "Simulation Distance", type: "number" },
  { key: "level-seed", label: "World Seed", type: "text" },
  { key: "pvp", label: "PvP Enabled", type: "boolean" },
  { key: "white-list", label: "Enforce Whitelist", type: "boolean" },
  { key: "online-mode", label: "Mojang Auth (online-mode)", type: "boolean" },
  { key: "allow-flight", label: "Allow Flight", type: "boolean" },
  { key: "enable-command-block", label: "Command Blocks", type: "boolean" },
  { key: "hardcore", label: "Hardcore Mode", type: "boolean" },
];

export default function ConfigTab({ server }: { server: McServer }) {
  const [properties, setProperties] = useState<Record<string, string>>({});
  const [rawText, setRawText] = useState("");
  const [rawMode, setRawMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingProps, setSavingProps] = useState(false);

  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([]);
  const [newPlayer, setNewPlayer] = useState("");
  const [wlBusy, setWlBusy] = useState(false);

  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    try {
      const [cfgRes, wlRes] = await Promise.all([
        fetch(`/api/panel/servers/${encodeURIComponent(server.id)}/config`, {
          cache: "no-store",
        }),
        fetch(`/api/panel/servers/${encodeURIComponent(server.id)}/whitelist`, {
          cache: "no-store",
        }),
      ]);
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as {
          properties: Record<string, string>;
          raw: string;
        };
        setProperties(cfg.properties || {});
        setRawText(cfg.raw || "");
      }
      if (wlRes.ok) {
        const wl = (await wlRes.json()) as { entries: WhitelistEntry[] };
        setWhitelist(wl.entries || []);
      }
    } finally {
      setLoading(false);
    }
  }, [server.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveProperties(e: React.FormEvent) {
    e.preventDefault();
    setSavingProps(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/config`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(rawMode ? { raw: rawText } : { properties }),
        }
      );
      const data = (await res.json()) as {
        properties?: Record<string, string>;
        raw?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to save server.properties");
      if (data.properties) setProperties(data.properties);
      if (data.raw) setRawText(data.raw);
      setMessage({
        type: "ok",
        text: "Saved server.properties. Restart the server if running to apply changes.",
      });
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Save failed",
      });
    } finally {
      setSavingProps(false);
    }
  }

  async function handleAddWhitelist(e: React.FormEvent) {
    e.preventDefault();
    if (!newPlayer.trim()) return;
    setWlBusy(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/whitelist`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: newPlayer.trim() }),
        }
      );
      const data = (await res.json()) as {
        entries?: WhitelistEntry[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to add player");
      setWhitelist(data.entries || []);
      setNewPlayer("");
      setMessage({ type: "ok", text: "Updated whitelist.json." });
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Whitelist add failed",
      });
    } finally {
      setWlBusy(false);
    }
  }

  async function handleRemoveWhitelist(username: string) {
    setWlBusy(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}/whitelist?username=${encodeURIComponent(username)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        entries?: WhitelistEntry[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to remove player");
      setWhitelist(data.entries || []);
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Whitelist remove failed",
      });
    } finally {
      setWlBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-[#232A38] bg-[#12161D] p-10 text-center font-mono text-xs text-zinc-500">
        Loading server.properties and whitelist.json...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* server.properties */}
      <form
        onSubmit={handleSaveProperties}
        className="rounded-xl border border-[#232A38] bg-[#12161D] lg:col-span-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232A38] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-amber-400" />
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              server.properties
            </h3>
            <span className="rounded bg-[#181D27] px-2 py-0.5 font-mono text-[11px] text-zinc-400">
              port={server.port}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRawMode((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232A38] bg-[#181D27] px-3 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-zinc-600"
            >
              <Code2 className="h-3.5 w-3.5" />
              {rawMode ? "Visual Editor" : "Raw File"}
            </button>
            <button
              type="submit"
              disabled={savingProps}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 font-display text-xs font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {savingProps ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Properties
            </button>
          </div>
        </div>

        {message && (
          <div
            className={`mx-5 mt-4 rounded-lg border px-3 py-2 text-xs ${
              message.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/30 bg-red-500/10 text-red-300"
            }`}
          >
            {message.text}
          </div>
        )}

        {rawMode ? (
          <div className="p-5">
            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              rows={18}
              spellCheck={false}
              className="w-full rounded-lg border border-[#232A38] bg-[#0B0D11] p-4 font-mono text-xs leading-relaxed text-zinc-200 focus:border-amber-500/70 focus:outline-none"
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
            {KNOWN_FIELDS.map((field) => {
              const val = properties[field.key] ?? "";
              if (field.type === "boolean") {
                const checked = val === "true";
                return (
                  <label
                    key={field.key}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-[#232A38] bg-[#0B0D11] px-3.5 py-2.5"
                  >
                    <div>
                      <div className="text-xs font-medium text-zinc-200">
                        {field.label}
                      </div>
                      <div className="font-mono text-[10px] text-zinc-500">
                        {field.key}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setProperties((prev) => ({
                          ...prev,
                          [field.key]: e.target.checked ? "true" : "false",
                        }))
                      }
                      className="h-4 w-4 rounded accent-amber-500"
                    />
                  </label>
                );
              }
              return (
                <div key={field.key}>
                  <label className="mb-1 flex items-center justify-between text-xs font-medium text-zinc-300">
                    <span>{field.label}</span>
                    <span className="font-mono text-[10px] text-zinc-500">
                      {field.key}
                    </span>
                  </label>
                  {field.type === "select" ? (
                    <select
                      value={val}
                      onChange={(e) =>
                        setProperties((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-[#232A38] bg-[#0B0D11] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-amber-500/70 focus:outline-none"
                    >
                      {field.options?.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field.type === "number" ? "number" : "text"}
                      value={val}
                      onChange={(e) =>
                        setProperties((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="w-full rounded-lg border border-[#232A38] bg-[#0B0D11] px-3 py-2 font-mono text-xs text-zinc-100 focus:border-amber-500/70 focus:outline-none"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </form>

      {/* whitelist.json */}
      <div className="flex flex-col rounded-xl border border-[#232A38] bg-[#12161D] lg:col-span-4">
        <div className="flex items-center justify-between border-b border-[#232A38] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            <h3 className="font-display text-sm font-semibold text-zinc-100">
              whitelist.json
            </h3>
          </div>
          <span className="rounded bg-[#181D27] px-2 py-0.5 font-mono text-xs text-zinc-400">
            {whitelist.length}
          </span>
        </div>

        <form
          onSubmit={handleAddWhitelist}
          className="flex gap-2 border-b border-[#232A38] p-3"
        >
          <input
            type="text"
            value={newPlayer}
            onChange={(e) => setNewPlayer(e.target.value)}
            placeholder="Minecraft username"
            className="min-w-0 flex-1 rounded-lg border border-[#232A38] bg-[#0B0D11] px-3 py-2 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={wlBusy || !newPlayer.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-2 font-display text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Add
          </button>
        </form>

        <div className="flex-1 divide-y divide-[#232A38] overflow-y-auto">
          {whitelist.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-zinc-500">
              Whitelist is empty. Toggle &ldquo;Enforce Whitelist&rdquo; and add
              usernames above.
            </div>
          ) : (
            whitelist.map((entry) => (
              <div
                key={entry.uuid || entry.name}
                className="flex items-center justify-between gap-2 px-4 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs font-semibold text-zinc-100">
                    {entry.name}
                  </div>
                  <div className="truncate font-mono text-[10px] text-zinc-500">
                    {entry.uuid}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={wlBusy}
                  onClick={() => void handleRemoveWhitelist(entry.name)}
                  className="rounded p-1.5 text-zinc-500 transition hover:bg-red-500/10 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
