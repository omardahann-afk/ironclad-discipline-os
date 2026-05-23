import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useApp, computeScore, todayStr } from "../lib/store";
import { getEventMessage } from "../lib/aiEvents";
import { Flame, ShieldCheck, Target, AlertTriangle, ClipboardCheck } from "lucide-react";
import { createElement } from "react";

/**
 * Watches app state for meaningful transitions and fires AI-toned toasts.
 * Runs once at the root level. Uses refs to compare against the prior snapshot
 * so we only emit on actual transitions (not on every re-render).
 */
export function useAiEvents() {
  const { state } = useApp();

  // Snapshot of the previous values we care about
  const prevCompletedIds = useRef<Set<string> | null>(null);
  const prevAllCriticalsDone = useRef<boolean | null>(null);
  const prevThresholdCleared = useRef<boolean | null>(null);
  const prevStreakAtRisk = useRef<boolean | null>(null);
  const prevLockInDate = useRef<string | null>(null);
  const initialised = useRef(!!sessionStorage.getItem("ic_events_init"));

  useEffect(() => {
    const completedIds = new Set(state.goals.filter((g) => g.completed).map((g) => g.id));
    const score = computeScore(state.goals);
    const criticals = state.goals.filter((g) => g.critical);
    const missedCriticals = criticals.filter((g) => !g.completed).map((g) => g.title);
    const allCriticalsDone = criticals.length > 0 && criticals.every((g) => g.completed);
    const thresholdCleared = score >= state.threshold;
    const streakAtRisk = !allCriticalsDone || score < state.threshold;

    // First pass — just record baseline, don't fire toasts on mount
    if (!initialised.current) {
      prevCompletedIds.current = completedIds;
      prevAllCriticalsDone.current = allCriticalsDone;
      prevThresholdCleared.current = thresholdCleared;
      prevStreakAtRisk.current = streakAtRisk;
      prevLockInDate.current = state.lastLockInDate;
      initialised.current = true;
      sessionStorage.setItem("ic_events_init", "1");
      return;
    }

    // 1) Critical goal newly completed (per-goal, may fire several)
    for (const g of state.goals) {
      if (!g.critical) continue;
      const wasDone = prevCompletedIds.current?.has(g.id) ?? false;
      if (g.completed && !wasDone) {
        const msg = getEventMessage("critical-complete", state.tone, { goal: g });
        toast(msg.title, {
          icon: createElement(ShieldCheck, { size: 16, color: "oklch(0.74 0.16 150)" }),
        });
      }
    }

    // 2) All criticals just became complete
    if (allCriticalsDone && !prevAllCriticalsDone.current) {
      const msg = getEventMessage("all-criticals-complete", state.tone, {
        score,
        threshold: state.threshold,
      });
      toast(msg.title, {
        icon: createElement(Target, { size: 16, color: "oklch(0.74 0.16 150)" }),
      });
    }

    // 3) Score crossed threshold (going up)
    if (thresholdCleared && !prevThresholdCleared.current) {
      const msg = getEventMessage("threshold-crossed", state.tone, {
        score,
        threshold: state.threshold,
      });
      toast(msg.title, {
        icon: createElement(Flame, { size: 16, color: "var(--color-ember)" }),
      });
    }

    // 4) Streak transitioned into "at risk" (was safe, now exposed)
    if (streakAtRisk && prevStreakAtRisk.current === false) {
      const msg = getEventMessage("streak-at-risk", state.tone, {
        streak: state.currentStreak,
        missedCriticals,
      });
      toast(msg.title, {
        icon: createElement(AlertTriangle, { size: 16, color: "oklch(0.62 0.22 25)" }),
      });
    }

    // 5) Daily check-in submitted (lock-in date changed to today)
    if (state.lastLockInDate !== prevLockInDate.current && state.lastLockInDate === todayStr()) {
      const msg = getEventMessage("checkin-submitted", state.tone, {
        score,
        threshold: state.threshold,
      });
      toast(msg.title, {
        id: `checkin-${state.lastLockInDate}`,
        icon: createElement(ClipboardCheck, { size: 16, color: "var(--color-ember)" }),
      });
    }

    // Update snapshots
    prevCompletedIds.current = completedIds;
    prevAllCriticalsDone.current = allCriticalsDone;
    prevThresholdCleared.current = thresholdCleared;
    prevStreakAtRisk.current = streakAtRisk;
    prevLockInDate.current = state.lastLockInDate;
  }, [state]);
}
