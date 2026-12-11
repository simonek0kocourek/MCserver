"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Save, Trash2, Upload, X } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import AnimatedContent from "@/components/reactbits/AnimatedContent";
import GlassSurface from "@/components/reactbits/GlassSurface";
import type { McServer } from "@/lib/types";

const MC_COLOR_CHIPS = [
  { code: "§a", label: "Green", hex: "#55FF55" },
  { code: "§b", label: "Aqua", hex: "#55FFFF" },
  { code: "§e", label: "Yellow", hex: "#FFFF55" },
  { code: "§6", label: "Gold", hex: "#FFAA00" },
  { code: "§c", label: "Red", hex: "#FF5555" },
  { code: "§l", label: "Bold", hex: "#FFFFFF" },
  { code: "§r", label: "Reset", hex: "#AAAAAA" },
];

const MC_COLOR_MAP: Record<string, string> = {
  "0": "#000000",
  "1": "#0000AA",
  "2": "#00AA00",
  "3": "#00AAAA",
  "4": "#AA0000",
  "5": "#AA00AA",
  "6": "#FFAA00",
  "7": "#AAAAAA",
  "8": "#555555",
  "9": "#5555FF",
  a: "#55FF55",
  b: "#55FFFF",
  c: "#FF5555",
  d: "#FF55FF",
  e: "#FFFF55",
  f: "#FFFFFF",
};

export function renderMcMotdPreview(raw: string): React.ReactNode {
  const parts: { text: string; color: string; bold: boolean }[] = [];
  let color = "#AAAAAA";
  let bold = false;
  let buf = "";

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if ((ch === "§" || ch === "&") && i + 1 < raw.length) {
      const code = raw[i + 1].toLowerCase();
      if (MC_COLOR_MAP[code] || code === "l" || code === "r") {
        if (buf) {
          parts.push({ text: buf, color, bold });
          buf = "";
        }
        if (MC_COLOR_MAP[code]) color = MC_COLOR_MAP[code];
        else if (code === "l") bold = true;
        else if (code === "r") {
          color = "#AAAAAA";
          bold = false;
        }
        i++;
        continue;
      }
    }
    buf += ch;
  }
  if (buf) parts.push({ text: buf, color, bold });

  return parts.length === 0 ? (
    <span className="text-zinc-400">A Minecraft Server</span>
  ) : (
    parts.map((p, idx) => (
      <span
        key={idx}
        style={{ color: p.color, fontWeight: p.bold ? 700 : 400 }}
      >
        {p.text}
      </span>
    ))
  );
}

async function resizeImageTo64Png(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D unavailable");

  // Center-crop square
  const minSide = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - minSide) / 2;
  const sy = (bitmap.height - minSide) / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(bitmap, sx, sy, minSide, minSide, 0, 0, size, size);
  bitmap.close();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode PNG"));
      },
      "image/png",
      1.0
    );
  });
}

export default function ServerIdentityModal({
  open,
  server,
  onClose,
  onSaved,
}: {
  open: boolean;
  server: McServer | null;
  onClose: () => void;
  onSaved: (updated: McServer) => void;
}) {
  const [name, setName] = useState("");
  const [motd, setMotd] = useState("");
  const [iconBlob, setIconBlob] = useState<Blob | null>(null);
  const [iconPreviewUrl, setIconPreviewUrl] = useState<string | null>(null);
  const [removeIcon, setRemoveIcon] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const serverId = server?.id ?? null;
  const serverRef = useRef(server);
  serverRef.current = server;

  useEffect(() => {
    const current = serverRef.current;
    if (!open || !serverId || !current) return;
    setName(current.name);
    setMotd(current.motd ?? current.name);
    setIconBlob(null);
    setRemoveIcon(false);
    setError(null);
    setIconPreviewUrl(
      current.hasIcon
        ? `/api/panel/servers/${encodeURIComponent(current.id)}/icon?v=${current.iconUpdatedAt || Date.now()}`
        : null
    );
  }, [open, serverId]);

  if (!open || !server) return null;

  async function handleFilePick(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      const pngBlob = await resizeImageTo64Png(file);
      const url = URL.createObjectURL(pngBlob);
      setIconBlob(pngBlob);
      setIconPreviewUrl(url);
      setRemoveIcon(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process image");
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!server) return;
    setSaving(true);
    setError(null);
    try {
      let latestServer = server;

      if (removeIcon && server.hasIcon && !iconBlob) {
        const delRes = await fetch(
          `/api/panel/servers/${encodeURIComponent(server.id)}/icon`,
          { method: "DELETE" }
        );
        if (!delRes.ok) throw new Error("Failed to remove server icon");
      } else if (iconBlob) {
        const fd = new FormData();
        fd.append("icon", iconBlob, "server-icon.png");
        const upRes = await fetch(
          `/api/panel/servers/${encodeURIComponent(server.id)}/icon`,
          { method: "POST", body: fd }
        );
        const upData = (await upRes.json().catch(() => ({}))) as { error?: string };
        if (!upRes.ok) throw new Error(upData.error || "Failed to upload icon");
      }

      const normalizedMotd = motd.replace(/&([0-9a-flr])/gi, "§$1");
      const patchRes = await fetch(
        `/api/panel/servers/${encodeURIComponent(server.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            motd: normalizedMotd,
          }),
        }
      );
      const patchData = (await patchRes.json()) as {
        server?: McServer;
        error?: string;
      };
      if (!patchRes.ok || !patchData.server) {
        throw new Error(patchData.error || "Failed to update server details");
      }
      latestServer = patchData.server;
      onSaved(latestServer);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <AnimatedContent className="w-full max-w-xl">
        <GlassSurface className="shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#6EE7A8]">
                Server Appearance
              </p>
              <h2 className="font-display text-lg font-bold text-white">
                Logo, Title &amp; MOTD
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSave} className="space-y-5 p-6">
            {/* Live Minecraft Multiplayer List Preview */}
            <div>
              <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Minecraft Multiplayer Preview (64&times;64 server-icon.png)
              </div>
              <div className="flex items-center gap-3.5 rounded-xl border border-white/[0.08] bg-[#0B0D11]/90 p-3.5">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#16181C]">
                  {iconPreviewUrl && !removeIcon ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={iconPreviewUrl}
                      alt="Server Icon Preview"
                      className="h-full w-full object-cover"
                      style={{ imageRendering: "pixelated" }}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-zinc-400">
                      <BrandLogo className="h-7 w-7" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-display text-sm font-bold text-white">
                      {name.trim() || server.name}
                    </span>
                    <span className="font-mono text-xs text-zinc-400">
                      {server.playerCount}/20
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-xs leading-snug">
                    {renderMcMotdPreview(motd)}
                  </div>
                </div>
              </div>
            </div>

            {/* Icon Upload */}
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] px-4 py-2 font-display text-xs font-semibold text-zinc-100 transition hover:border-[#1BD96A]/50 hover:bg-white/[0.09]">
                <ImagePlus className="h-4 w-4 text-[#1BD96A]" />
                Upload Server Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFilePick(e.target.files?.[0] || null)}
                />
              </label>

              {(iconPreviewUrl && !removeIcon) && (
                <button
                  type="button"
                  onClick={() => {
                    setIconBlob(null);
                    setIconPreviewUrl(null);
                    setRemoveIcon(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-300 transition hover:bg-red-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Logo
                </button>
              )}
              <span className="font-mono text-[11px] text-zinc-500">
                Auto-resized to 64&times;64 PNG
              </span>
            </div>

            {/* Title */}
            <div>
              <label className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-zinc-400">
                Server Display Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={48}
                required
                className="w-full rounded-xl border border-white/[0.1] bg-[#0D1015]/80 px-3.5 py-2.5 text-sm text-white focus:border-[#1BD96A]/70 focus:outline-none"
              />
            </div>

            {/* MOTD / Text Under Title */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="font-mono text-xs uppercase tracking-wider text-zinc-400">
                  MOTD (Text under server name)
                </label>
                <div className="flex flex-wrap gap-1">
                  {MC_COLOR_CHIPS.map((chip) => (
                    <button
                      key={chip.code}
                      type="button"
                      onClick={() => setMotd((prev) => `${prev}${chip.code}`)}
                      title={`Insert ${chip.label} (${chip.code})`}
                      className="rounded border border-white/10 bg-[#111317] px-1.5 py-0.5 font-mono text-[10px] transition hover:border-white/30"
                      style={{ color: chip.hex }}
                    >
                      {chip.code}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={motd}
                onChange={(e) => setMotd(e.target.value)}
                maxLength={120}
                placeholder="e.g. §aAeronautics SMP §7- §fplay.sim0nek.com"
                className="w-full rounded-xl border border-white/[0.1] bg-[#0D1015]/80 px-3.5 py-2.5 font-mono text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-[#1BD96A]/70 focus:outline-none"
              />
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-white/[0.1] px-4 py-2 text-sm text-zinc-300 transition hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1BD96A] px-4 py-2 font-display text-sm font-bold text-[#09130D] transition hover:bg-[#2EE37A] disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </form>
        </GlassSurface>
      </AnimatedContent>
    </div>
  );
}
