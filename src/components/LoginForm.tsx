"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff, Lock, ShieldAlert } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import AnimatedContent from "@/components/reactbits/AnimatedContent";
import BlurText from "@/components/reactbits/BlurText";
import GlassSurface from "@/components/reactbits/GlassSurface";
import ShinyText from "@/components/reactbits/ShinyText";

export default function LoginForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Authentication failed");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AnimatedContent>
      <GlassSurface
        width="100%"
        height="auto"
        borderRadius={28}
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
        <div className="w-full p-8">
        <div className="mb-7 flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06] text-white">
            <BrandLogo className="h-7 w-7" />
          </div>
          <div>
            <div className="font-mono text-[11px] font-medium uppercase tracking-[0.18em]">
              <ShinyText text="ORACLE ARM64 · 24 GB NODE" />
            </div>
            <h1 className="font-display text-xl font-bold tracking-tight text-white">
              <BlurText text="play.sim0nek.com" />
            </h1>
          </div>
        </div>

        <p className="mb-6 text-sm leading-relaxed text-zinc-300">
          Enter your administrator password to manage Minecraft instances, stream
          live consoles, and deploy Modrinth mods &amp; modpacks.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-password"
              className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-zinc-400"
            >
              Admin Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                id="admin-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                autoFocus
                required
                className="w-full rounded-xl border border-white/[0.1] bg-[#0B0D12]/80 py-3 pl-10 pr-10 font-mono text-sm text-white placeholder:text-zinc-500 transition focus:border-[#1BD96A]/70 focus:outline-none focus:ring-2 focus:ring-[#1BD96A]/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 transition hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !password}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1BD96A] px-4 py-3 font-display text-sm font-bold text-[#09130D] transition hover:bg-[#2EE37A] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>{loading ? "Verifying session..." : "Sign in to Panel"}</span>
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>
        </div>
      </GlassSurface>
    </AnimatedContent>
  );
}
