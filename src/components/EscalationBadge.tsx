/**
 * Subtle visual indicator of how long the current "next move" has been
 * sitting open. Style intensifies with level without being loud:
 *
 *   L1 OPEN           → muted iron
 *   L2 DELAYING       → ember outline
 *   L3 RESISTING      → ember filled, slow pulse
 *   L4 BREAKING SYSTEM→ red, fast pulse
 *
 * Self-contained: reads its state from `escalation.ts` based on the task id
 * passed in. Re-renders every 30 s so the level updates while the user
 * stays on screen.
 */
import { useEffect, useState } from "react";
import {
  escalationLabel,
  escalationLevel,
  getTaskAgeMinutes,
} from "../lib/escalation";

type Props = {
  taskId: string | null;
  size?: "xs" | "sm";
  className?: string;
};

export function EscalationBadge({ taskId, size = "xs", className = "" }: Props) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  if (!taskId) return null;
  const age = getTaskAgeMinutes(taskId);
  const lvl = escalationLevel(age);

  // Visual scale per level. We keep L1 nearly invisible so it doesn't add
  // noise on a fresh task.
  const styles: Record<
    1 | 2 | 3 | 4,
    { bg: string; color: string; border: string; pulse: boolean; intense: boolean }
  > = {
    1: {
      bg: "oklch(0.20 0.008 270)",
      color: "oklch(0.65 0.02 270)",
      border: "oklch(0.30 0.01 270)",
      pulse: false,
      intense: false,
    },
    2: {
      bg: "oklch(0.22 0.04 55 / 0.35)",
      color: "oklch(0.78 0.16 55)",
      border: "oklch(0.55 0.16 55 / 0.55)",
      pulse: false,
      intense: false,
    },
    3: {
      bg: "oklch(0.32 0.14 45 / 0.55)",
      color: "oklch(0.92 0.12 50)",
      border: "oklch(0.70 0.20 45 / 0.7)",
      pulse: true,
      intense: true,
    },
    4: {
      bg: "oklch(0.32 0.18 25 / 0.65)",
      color: "oklch(0.94 0.16 30)",
      border: "oklch(0.62 0.22 25 / 0.85)",
      pulse: true,
      intense: true,
    },
  };
  const s = styles[lvl];
  const pad = size === "xs" ? "px-1.5 py-0.5" : "px-2 py-1";
  const text = size === "xs" ? "text-[9px]" : "text-[10px]";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded text-stencil ${pad} ${text} ${className}`}
      style={{
        background: s.bg,
        color: s.color,
        border: `1px solid ${s.border}`,
        letterSpacing: "0.08em",
        boxShadow: s.intense ? `0 0 10px -2px ${s.border}` : undefined,
      }}
      title={`Open ${age} min`}
      aria-label={`Escalation level ${lvl}: ${escalationLabel[lvl]}`}
    >
      <span
        className={`w-1 h-1 rounded-full ${s.pulse ? "pulse-dot" : ""}`}
        style={{ background: s.color, boxShadow: `0 0 6px ${s.color}` }}
      />
      {escalationLabel[lvl]}
    </span>
  );
}
