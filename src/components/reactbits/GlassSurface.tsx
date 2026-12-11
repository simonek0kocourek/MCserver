"use client";

import { useRef, useState } from "react";

export default function GlassSurface({
  children,
  className = "",
  spotlightColor = "rgba(27, 217, 106, 0.16)",
  interactive = true,
}: {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  interactive?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [hover, setHover] = useState(false);

  function handleMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!interactive || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMove}
      onMouseEnter={() => interactive && setHover(true)}
      onMouseLeave={() => interactive && setHover(false)}
      className={`rb-glass-surface relative overflow-hidden rounded-2xl ${className}`}
    >
      {/* Masked luminous liquid glass rim */}
      <div aria-hidden="true" className="rb-glass-rim pointer-events-none" />
      {/* 135-deg subtle glass sheen */}
      <div aria-hidden="true" className="rb-glass-sheen pointer-events-none" />
      {/* Cursor specular highlight */}
      {interactive && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-px transition-opacity duration-300"
          style={{
            opacity: hover ? 1 : 0,
            background: `radial-gradient(460px circle at ${pos.x}px ${pos.y}px, ${spotlightColor}, transparent 62%)`,
          }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
