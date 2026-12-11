"use client";

import { useEffect, useRef, useState } from "react";

export default function CountUp({
  to,
  decimals = 0,
  durationMs = 550,
  suffix = "",
  className = "",
}: {
  to: number;
  decimals?: number;
  durationMs?: number;
  suffix?: string;
  className?: string;
}) {
  const [display, setDisplay] = useState(to);
  const fromRef = useRef(to);

  useEffect(() => {
    const startVal = fromRef.current;
    const endVal = to;
    if (Math.abs(startVal - endVal) < 0.001) {
      setDisplay(endVal);
      return;
    }

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const val = startVal + (endVal - startVal) * eased;
      setDisplay(val);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        fromRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      fromRef.current = endVal;
    };
  }, [to, durationMs]);

  return (
    <span className={className}>
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}
