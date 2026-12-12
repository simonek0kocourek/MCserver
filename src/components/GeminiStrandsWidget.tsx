"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Send, Sparkles, Trash2, X } from "lucide-react";
import Strands from "@/components/reactbits/Strands";
import type { McServer } from "@/lib/types";

interface AttachedImage {
  id: string;
  mimeType: string;
  dataUrl: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  images?: AttachedImage[];
}

async function compressImageToDataUrl(file: File): Promise<AttachedImage> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Invalid image"));
      el.src = bitmapUrl;
    });

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unsupported");
    ctx.drawImage(img, 0, 0, w, h);

    const mimeType = file.type === "image/png" ? "image/png" : "image/jpeg";
    const dataUrl = canvas.toDataURL(mimeType, 0.85);
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mimeType,
      dataUrl,
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export default function GeminiStrandsWidget({
  activeServer,
}: {
  activeServer: McServer | null;
}) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [images, setImages] = useState<AttachedImage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const widgetRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, sending]);

  async function addFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return;
    setError(null);
    const remaining = Math.max(0, 4 - images.length);
    const chosen = files.slice(0, remaining);
    try {
      const processed = await Promise.all(chosen.map(compressImageToDataUrl));
      setImages((prev) => [...prev, ...processed].slice(0, 4));
    } catch {
      setError("Could not read one of the selected images.");
    }
  }

  async function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(e.clipboardData?.items || []);
    const imgFiles = items
      .filter((item) => item.type.startsWith("image/"))
      .map((item) => item.getAsFile())
      .filter((f): f is File => f !== null);
    if (imgFiles.length > 0) {
      e.preventDefault();
      await addFiles(imgFiles);
    }
  }

  async function handleSend() {
    const text = input.trim();
    if ((!text && images.length === 0) || sending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: text || "(Sent image)",
      images: images.length > 0 ? [...images] : undefined,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setImages([]);
    setSending(true);
    setError(null);

    try {
      const res = await fetch("/api/panel/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serverId: activeServer?.id,
          messages: nextHistory.map((m) => ({
            role: m.role,
            text: m.text,
            images: m.images?.map((img) => ({
              mimeType: img.mimeType,
              dataUrl: img.dataUrl,
            })),
          })),
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || "Gemini failed to respond");
      }
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: data.reply! },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reach Gemini");
    } finally {
      setSending(false);
    }
  }

  return (
    <div ref={widgetRef} className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {/* Smoothly Expanding Floating Gemini Chat Window (Grows from small pill to full panel) */}
      <div
        data-lenis-prevent
        aria-hidden={!open}
        className={`mc-panel-glass flex h-[480px] w-[340px] origin-bottom-right flex-col overflow-hidden rounded-3xl shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:w-[400px] ${
          open
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-4 scale-[0.22] opacity-0"
        }`}
      >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1BD96A]/20 text-[#6EE7A8]">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <div>
                <div className="font-display text-xs font-bold text-white">
                  Gemini Hydrogen
                </div>
                <div className="font-mono text-[10px] text-[#9AA6B8]">
                  {activeServer
                    ? `${activeServer.name} · ${activeServer.software} ${activeServer.mcVersion}`
                    : "Server Assistant"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMessages([]);
                    setError(null);
                  }}
                  title="Clear chat"
                  className="rounded-lg p-1.5 text-[#9AA6B8] transition hover:bg-white/[0.08] hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close"
                className="rounded-lg p-1.5 text-[#9AA6B8] transition hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={listRef}
            data-lenis-prevent
            className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5 text-xs"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-4 text-center">
                <p className="font-display text-sm font-semibold text-white">
                  Need help with your server?
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9AA6B8]">
                  Ask anything about mods, crashes, commands, or performance — or
                  paste/attach a screenshot directly.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex flex-col ${
                    m.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[86%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 leading-relaxed ${
                      m.role === "user"
                        ? "bg-[#1BD96A]/20 text-white"
                        : "bg-white/[0.06] text-[#E2E8F0]"
                    }`}
                  >
                    {m.images && m.images.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {m.images.map((img) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={img.id}
                            src={img.dataUrl}
                            alt="Attached"
                            className="h-20 w-20 rounded-lg border border-white/10 object-cover"
                          />
                        ))}
                      </div>
                    )}
                    {m.text}
                  </div>
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 text-[#6EE7A8]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="font-mono text-[11px]">Thinking...</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-red-500/15 px-3 py-2 text-[11px] text-red-200">
                {error}
              </div>
            )}
          </div>

          {/* Attached image previews */}
          {images.length > 0 && (
            <div className="flex flex-wrap gap-2 border-t border-white/[0.06] px-3.5 py-2">
              {images.map((img) => (
                <div key={img.id} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.dataUrl}
                    alt="Preview"
                    className="h-12 w-12 rounded-lg border border-white/15 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setImages((prev) => prev.filter((x) => x.id !== img.id))
                    }
                    className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/85 text-white hover:bg-red-500"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Input Bar */}
          <div className="flex items-end gap-2 border-t border-white/[0.08] p-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image (or Ctrl+V paste)"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-[#CBD5E1] transition hover:bg-white/[0.14] hover:text-white"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={(e) => void handlePaste(e)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Ask Gemini or paste screenshot..."
              className="max-h-24 min-h-[36px] flex-1 resize-none rounded-xl bg-black/35 px-3 py-2 text-xs text-white placeholder:text-[#7E8A9C] focus:outline-none focus:ring-1 focus:ring-[#1BD96A]/60"
            />
            <button
              type="button"
              disabled={sending || (!input.trim() && images.length === 0)}
              onClick={() => void handleSend()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1BD96A] text-[#09130D] transition hover:bg-[#2EE37A] disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
      </div>

      {/* React Bits Strands Frosted Glass Orb Trigger */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Ask Gemini Hydrogen"
        aria-label="Open Gemini Hydrogen Assistant"
        className="group relative h-[68px] w-[68px] overflow-hidden rounded-full shadow-[0_12px_32px_rgba(0,0,0,0.65)] transition-transform duration-300 hover:scale-105 active:scale-95"
      >
        <Strands
          colors={["#1BD96A", "#38BDF8", "#A78BFA", "#34D399"]}
          glass={true}
          interactive={true}
          clickPulse={true}
          listening={sending || open}
          energy={open ? 1.25 : 0.9}
          scale={1.15}
          maxDevicePixelRatio={1.5}
          className="h-full w-full"
        />
      </button>
    </div>
  );
}
