"use client";

export default function GlowProgressBar({
  percent,
  accent = "#1BD96A",
}: {
  percent: number;
  accent?: string;
}) {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(percent) ? percent : 0));
  const widthPct = clamped === 0 ? 0 : Math.max(2.5, clamped);

  return (
    <div className="relative h-5 w-full overflow-hidden">
      {/* Soft bottom ambient illumination rising strictly inside this bottom strip */}
      {widthPct > 0 && (
        <div
          aria-hidden="true"
          style={{
            width: `${widthPct}%`,
            background: `linear-gradient(to top, ${accent}38 0%, transparent 100%)`,
          }}
          className="pointer-events-none absolute inset-y-0 left-0 transition-[width] duration-500 ease-out"
        />
      )}

      {/* Flush bottom progress bar track */}
      <div className="absolute inset-x-0 bottom-0 h-[4px] bg-white/[0.08]">
        <div
          style={{ width: `${widthPct}%` }}
          className="rb-progress-beam relative h-full rounded-r-full transition-[width] duration-500 ease-out"
        >
          {widthPct > 0 && (
            <span
              aria-hidden="true"
              style={{ boxShadow: `0 0 12px 2px ${accent}` }}
              className="absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
}
