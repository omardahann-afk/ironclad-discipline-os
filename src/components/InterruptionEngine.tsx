/**
 * InterruptionEngine — single contextual nudge surfaced on the Home screen.
 *
 * Picks ONE active interruption from live system state, in priority order:
 *   1. STREAK AT RISK   (missed critical)
 *   2. INACTIVITY       (no meaningful action in 30+ minutes during the day)
 *   3. END OF DAY       (after 20:00, score still under threshold)
 *   4. APP OPEN BAND    (low / mid / threshold / high — pure status nudge)
 *
 * Rules:
 *   - Only one interruption is rendered at a time.
 *   - A short per-message cooldown (10 min) prevents spam.
 *   - Always grounded in real data — references the actual missed task / score.
 *   - Dismissal hides ALL interruptions for 30 minutes (cool-down).
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Clock, Moon, Zap, X } from "lucide-react";
import { useApp, computeScore, nextMove } from "../lib/store";
import { getLastAction } from "../lib/actionLog";

type Interruption = {
  id: string;
  kind: "risk" | "inactivity" | "end_of_day" | "low" | "mid" | "threshold" | "high";
  title: string;
  body: string;
  cta?: { label: string; to: string };
  tone: "danger" | "warn" | "ember" | "success";
};

const COOLDOWN_KEY = "ironclad_interruption_cooldown_v1";
const SHOWN_KEY = "ironclad_interruption_shown_v1";
const COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes after dismissal
const PER_ID_REPEAT_MS = 10 * 60 * 1000; // same interruption max once per 10 min
const INACTIVITY_THRESHOLD_MS = 30 * 60 * 1000; // 30 min idle counts as stalled

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, val: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    /* ignore */
  }
}

export function InterruptionEngine() {
  const { state } = useApp();
  const [now, setNow] = useState(() => Date.now());
  const [dismissedAt, setDismissedAt] = useState<number>(
    () => readJson<number>(COOLDOWN_KEY) ?? 0
  );

  // Re-tick every minute so end-of-day / inactivity triggers update naturally.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const interruption = useMemo<Interruption | null>(() => {
    if (now - dismissedAt < COOLDOWN_MS) return null;

    const score = computeScore(state.goals);
    const next = nextMove(state.goals);
    const missedCriticals = state.goals.filter((g) => g.critical && !g.completed);
    const hour = new Date(now).getHours();
    const lastAction = getLastAction();
    const idleMs = lastAction ? now - lastAction.at : Infinity;
    const threshold = state.threshold;

    // 1. STREAK AT RISK — open critical, score below threshold.
    if (missedCriticals.length > 0 && score < threshold) {
      const c = missedCriticals[0];
      return {
        id: `risk:${c.id}`,
        kind: "risk",
        title: "Streak exposed",
        body: `${c.title} still open (+${c.weight}). ${threshold - score} pts to threshold.`,
        cta: next ? { label: "Execute next", to: "/home" } : undefined,
        tone: "danger",
      };
    }

    // 2. INACTIVITY — daytime hours, idle for 30+ minutes, day not yet won.
    if (
      hour >= 8 &&
      hour < 22 &&
      idleMs > INACTIVITY_THRESHOLD_MS &&
      score < threshold &&
      next
    ) {
      const mins = Math.min(180, Math.round(idleMs / 60_000));
      return {
        id: "inactivity",
        kind: "inactivity",
        title: "You stalled",
        body: `${mins}m no movement. ${next.title} still open (+${next.weight}).`,
        cta: { label: "Move now", to: "/home" },
        tone: "warn",
      };
    }

    // 3. END OF DAY — after 20:00, day not secured.
    if (hour >= 20 && score < threshold) {
      const gap = threshold - score;
      return {
        id: "eod",
        kind: "end_of_day",
        title: "Closing window",
        body: `${gap} pts short. Don't leave them on the table.`,
        cta: next ? { label: `Execute ${next.title}`, to: "/home" } : undefined,
        tone: "warn",
      };
    }

    // 4. APP OPEN BAND — quiet pulse based on where you stand.
    if (score >= threshold + 15) {
      return {
        id: `high:${Math.floor(now / (60 * 60 * 1000))}`, // bucket by hour
        kind: "high",
        title: "Finish strong",
        body: next ? `One more lock: ${next.title}.` : "All closed. Hold the standard.",
        cta: next ? { label: "Lock it", to: "/home" } : undefined,
        tone: "success",
      };
    }
    if (score >= threshold) {
      return {
        id: `threshold:${Math.floor(now / (60 * 60 * 1000))}`,
        kind: "threshold",
        title: "Hold the line",
        body: next ? `${next.title} still open. Push for stretch.` : "Day secured. Stretch it.",
        cta: next ? { label: "Push next", to: "/home" } : undefined,
        tone: "ember",
      };
    }
    if (score >= threshold * 0.6) {
      return {
        id: `mid:${Math.floor(now / (60 * 60 * 1000))}`,
        kind: "mid",
        title: "Close the gap",
        body: `${threshold - score} pts to threshold.${next ? ` Start with ${next.title}.` : ""}`,
        cta: next ? { label: "Execute", to: "/home" } : undefined,
        tone: "ember",
      };
    }
    if (next) {
      return {
        id: `low:${Math.floor(now / (60 * 60 * 1000))}`,
        kind: "low",
        title: "You're slipping",
        body: `Score ${score}/100. Fix it. Start: ${next.title}.`,
        cta: { label: "Move", to: "/home" },
        tone: "danger",
      };
    }

    return null;
  }, [state.goals, state.threshold, now, dismissedAt]);

  // De-dupe per id within a 10-minute window — read once per interruption id
  // change. CRITICAL: never write to localStorage during render — that mutates
  // module-external state on every re-render and, combined with parent state
  // updates, can drive React/TanStack-Router into a max-update-depth loop.
  const shownLog = useMemo<Record<string, number>>(
    () => readJson<Record<string, number>>(SHOWN_KEY) ?? {},
    // Recompute when the active interruption id changes — not on every tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [interruption?.id]
  );
  const suppressed =
    !!interruption &&
    !!shownLog[interruption.id] &&
    now - shownLog[interruption.id] < PER_ID_REPEAT_MS;

  // Persist "shown" stamp in an effect, not in render.
  useEffect(() => {
    if (!interruption || suppressed) return;
    const next = { ...(readJson<Record<string, number>>(SHOWN_KEY) ?? {}), [interruption.id]: Date.now() };
    writeJson(SHOWN_KEY, next);
    // Only re-run when the active interruption id changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interruption?.id]);

  if (!interruption || suppressed) return null;

  const palette = {
    danger: {
      bg: "linear-gradient(135deg, oklch(0.30 0.18 25 / 0.55), oklch(0.16 0.01 25 / 0.85))",
      border: "oklch(0.58 0.24 25 / 0.55)",
      icon: "oklch(0.85 0.18 30)",
      iconBg: "oklch(0.58 0.24 25 / 0.22)",
      stencil: "oklch(0.85 0.18 30)",
    },
    warn: {
      bg: "linear-gradient(135deg, oklch(0.28 0.10 60 / 0.55), oklch(0.16 0.01 270 / 0.85))",
      border: "oklch(0.72 0.18 55 / 0.45)",
      icon: "var(--color-ember)",
      iconBg: "oklch(0.72 0.20 55 / 0.18)",
      stencil: "var(--color-ember)",
    },
    ember: {
      bg: "linear-gradient(135deg, oklch(0.22 0.05 50 / 0.6), oklch(0.16 0.01 270 / 0.85))",
      border: "oklch(0.72 0.20 55 / 0.4)",
      icon: "var(--color-ember)",
      iconBg: "oklch(0.72 0.20 55 / 0.18)",
      stencil: "var(--color-ember)",
    },
    success: {
      bg: "linear-gradient(135deg, oklch(0.24 0.10 150 / 0.45), oklch(0.16 0.01 270 / 0.85))",
      border: "oklch(0.74 0.16 150 / 0.45)",
      icon: "var(--color-success)",
      iconBg: "oklch(0.74 0.16 150 / 0.18)",
      stencil: "var(--color-success)",
    },
  }[interruption.tone];

  const Icon =
    interruption.kind === "inactivity"
      ? Clock
      : interruption.kind === "end_of_day"
        ? Moon
        : interruption.kind === "risk" || interruption.kind === "low"
          ? AlertTriangle
          : Zap;

  return (
    <div
      className="rounded-2xl p-4 flex items-start gap-3 animate-fade-in"
      style={{
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        boxShadow: `0 0 24px -10px ${palette.border}`,
      }}
      role="status"
      aria-live="polite"
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: palette.iconBg, color: palette.icon }}
      >
        <Icon size={18} strokeWidth={2.5} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-stencil text-[10px]" style={{ color: palette.stencil }}>
          {interruption.title}
        </div>
        <div className="text-display text-sm leading-tight mt-0.5">{interruption.body}</div>
        {interruption.cta && (
          <Link
            to={interruption.cta.to}
            className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-lg text-stencil text-[10px] active:scale-95 transition"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            {interruption.cta.label}
          </Link>
        )}
      </div>
      <button
        onClick={() => {
          const t = Date.now();
          setDismissedAt(t);
          writeJson(COOLDOWN_KEY, t);
        }}
        aria-label="Dismiss"
        className="shrink-0 -mr-1 -mt-0.5 p-1 text-muted-foreground active:scale-95"
      >
        <X size={14} />
      </button>
    </div>
  );
}
