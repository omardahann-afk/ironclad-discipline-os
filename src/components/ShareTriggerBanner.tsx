/**
 * Score-aware viral share prompt.
 *
 * Watches live app state and pops a single, dismissible banner when the
 * operator hits a milestone worth capturing (threshold cleared, 90+ score,
 * streak milestone). Uses the existing shareCard generator. Each trigger
 * is shown once per day per kind via localStorage so it never nags.
 */
import { useEffect, useRef, useState } from "react";
import { Share2, X } from "lucide-react";
import { toast } from "sonner";
import { useApp, computeScore } from "../lib/store";
import {
  detectShareTrigger,
  shareTriggerCopy,
  type ShareTriggerKind,
} from "../lib/ironcladVoice";
import { shareStreakCard } from "../lib/shareCard";

const SEEN_KEY = "ironclad_share_triggers_v1";

function readSeen(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function markSeen(kind: string) {
  if (typeof window === "undefined") return;
  try {
    const map = readSeen();
    map[kind] = new Date().toISOString().slice(0, 10);
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

function alreadySeenToday(kind: string): boolean {
  const map = readSeen();
  return map[kind] === new Date().toISOString().slice(0, 10);
}

export function ShareTriggerBanner() {
  const { state } = useApp();
  const score = computeScore(state.goals);
  const prevScoreRef = useRef<number>(score);
  const prevStreakRef = useRef<number>(state.currentStreak);
  const [active, setActive] = useState<NonNullable<ShareTriggerKind> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const kind = detectShareTrigger({
      score,
      threshold: state.threshold,
      currentStreak: state.currentStreak,
      previousScore: prevScoreRef.current,
      previousStreak: prevStreakRef.current,
    });
    prevScoreRef.current = score;
    prevStreakRef.current = state.currentStreak;
    if (!kind) return;
    if (alreadySeenToday(kind)) return;
    setActive(kind);
  }, [score, state.threshold, state.currentStreak]);

  if (!active) return null;
  const copy = shareTriggerCopy(active, state.currentStreak);

  const dismiss = () => {
    if (active) markSeen(active);
    setActive(null);
  };

  const onShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await shareStreakCard({
        streak: state.currentStreak,
        bestStreak: state.bestStreak,
        mission: state.mission,
        name: state.name,
      });
      toast(result === "shared" ? "Shared." : "Card downloaded.", {
        icon: <Share2 size={16} color="var(--color-ember)" />,
      });
      if (active) markSeen(active);
      setActive(null);
    } catch (err) {
      console.error(err);
      toast.error("Share failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="mt-4 rounded-2xl p-4 relative overflow-hidden animate-fade-in"
      style={{
        background:
          "linear-gradient(135deg, oklch(0.26 0.10 55 / 0.65) 0%, oklch(0.14 0.008 270 / 0.95) 100%)",
        border: "1px solid oklch(0.55 0.18 55 / 0.55)",
        boxShadow: "0 0 28px -10px oklch(0.72 0.20 55 / 0.55)",
      }}
    >
      <button
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute top-2 right-2 p-1 text-muted-foreground active:scale-95"
      >
        <X size={14} />
      </button>
      <div
        className="text-stencil text-[10px]"
        style={{ color: "var(--color-ember)" }}
      >
        IRONCLAD · Share Moment
      </div>
      <div className="text-display text-lg mt-1.5 leading-snug">
        {copy.title}
      </div>
      <div className="text-xs text-muted-foreground mt-0.5">{copy.subtitle}</div>
      <button
        onClick={onShare}
        disabled={busy}
        className="mt-3 w-full flex items-center justify-center gap-2 rounded-xl py-2.5 active:scale-[0.99] transition disabled:opacity-60"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
        }}
      >
        <Share2 size={15} strokeWidth={2.5} />
        <span className="text-stencil text-xs tracking-[0.18em]">
          {busy ? "PREPARING…" : "SHARE PROGRESS"}
        </span>
      </button>
    </div>
  );
}
