"use client";

import { useEffect, useRef, useState } from "react";

import { animateSequence, easeInOutCubic, easeOutBack, prefersReducedMotion } from "@/lib/motion";

// Virtual fuel gauge: a semicircle from Empty (left) to Full (right) with the
// reserve zone at the left. The needle animates: on the first open it sweeps
// to Full and back like an ignition check; after that it moves from its last
// position (so a fill visibly "pours in").
// Drawing follows the Soft UI handoff: viewBox 300 × 196, arc r 120 at 150,160,
// stroke 18, 9 ticks, needle 4, hub r 9; orange on reserve, cobalt otherwise.

type GaugeProps = {
  fraction: number | null; // 0–1 of the range above reserve; null when unknown
  onReserve?: boolean;
  reserveShare?: number | null; // reserve ÷ tank when known; drawn to scale
  size?: number;
  id?: string; // remembers the last position per vehicle
};

const DEFAULT_RESERVE_SHARE = 0.15; // used when tank capacity or reserve is unknown
const CX = 150;
const CY = 160;
const R = 120;

// Shared across mounts so navigating back animates from where the needle was.
let ignitionDone = false;
const lastLevels = new Map<string, number>();

function point(level: number, radius: number) {
  const angle = Math.PI * (1 - level);
  return `${(CX + radius * Math.cos(angle)).toFixed(1)} ${(CY - radius * Math.sin(angle)).toFixed(1)}`;
}

function arc(to: number) {
  return `M ${point(0, R)} A ${R} ${R} 0 0 1 ${point(to, R)}`;
}

export default function Gauge({ fraction, onReserve = false, reserveShare, size = 280, id = "default" }: GaugeProps) {
  const share = reserveShare && reserveShare > 0 && reserveShare < 0.5 ? reserveShare : DEFAULT_RESERVE_SHARE;
  const known = fraction !== null;
  const target = onReserve ? share * 0.5 : known ? share + (1 - share) * Math.min(1, Math.max(0, fraction)) : 0;
  const [level, setLevel] = useState(() => lastLevels.get(id) ?? 0);
  const levelRef = useRef(level);

  useEffect(() => {
    const update = (value: number) => {
      levelRef.current = value;
      lastLevels.set(id, value);
      setLevel(value);
    };

    if (prefersReducedMotion()) {
      const frame = requestAnimationFrame(() => update(target));
      return () => cancelAnimationFrame(frame);
    }

    const steps = ignitionDone
      ? [{ to: target, duration: 1100, easing: easeOutBack }]
      : [
          { to: 1, duration: 650, easing: easeInOutCubic, delay: 150 },
          { to: target, duration: 1100, easing: easeOutBack, delay: 80 },
        ];
    ignitionDone = true;
    return animateSequence(levelRef.current, steps, update);
  }, [target, id]);

  const shown = Math.min(1, Math.max(0, level));
  const low = onReserve || (known && (fraction as number) < 0.15);
  const colour = low ? "var(--reserve)" : "var(--primary)";
  const showNeedle = known || onReserve;
  const ticks = Array.from({ length: 9 }, (_, index) => `M ${point(index / 8, 138)} L ${point(index / 8, index % 4 === 0 ? 150 : 145)}`).join(" ");

  return (
    <svg viewBox="0 0 300 196" width={size} height={(size * 196) / 300} role="img" aria-label="Estimated fuel level" className="overflow-visible">
      <path d={ticks} stroke="var(--border-strong)" strokeWidth={2} strokeLinecap="round" fill="none" />
      <path d={arc(1)} stroke="var(--gauge-track)" strokeWidth={18} fill="none" strokeLinecap="round" />
      <path d={arc(share)} stroke="var(--reserve-track)" strokeWidth={18} fill="none" strokeLinecap="round" className={low ? "gauge-breathe" : undefined} />
      {showNeedle && shown > 0.002 ? <path d={arc(Math.max(shown, 0.02))} stroke={colour} strokeWidth={18} fill="none" strokeLinecap="round" /> : null}

      <text x={30} y={192} textAnchor="middle" fill="var(--muted)" style={{ font: "600 13px var(--font-sans)" }}>E</text>
      <text x={270} y={192} textAnchor="middle" fill="var(--muted)" style={{ font: "600 13px var(--font-sans)" }}>F</text>

      {showNeedle ? (
        <g>
          <path d={`M ${point(shown, 12)} L ${point(shown, 86)}`} stroke={colour} strokeWidth={4} strokeLinecap="round" fill="none" />
          <circle cx={CX} cy={CY} r={9} fill="var(--surface)" stroke={colour} strokeWidth={4} />
        </g>
      ) : null}
    </svg>
  );
}
