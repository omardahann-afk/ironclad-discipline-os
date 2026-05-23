import type { AiTone, Goal } from "./store";

type EventKind =
  | "critical-complete"
  | "all-criticals-complete"
  | "threshold-crossed"
  | "streak-at-risk"
  | "checkin-submitted";

const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

export function getEventMessage(
  kind: EventKind,
  tone: AiTone,
  ctx: {
    goal?: Goal;
    score?: number;
    threshold?: number;
    streak?: number;
    missedCriticals?: string[];
  }
): { title: string; body?: string } {
  const { goal, score = 0, threshold = 0, streak = 0, missedCriticals = [] } = ctx;
  const name = goal?.title ?? "task";

  const banks: Record<EventKind, Record<AiTone, string[]>> = {
    "critical-complete": {
      commander: [
        `${name} closed. Next.`,
        `Critical down. Don't stop.`,
        `${name} logged. Keep moving.`,
      ],
      balanced: [
        `${name} done. One less critical open.`,
        `Critical complete. Push the next one.`,
      ],
      supportive: [
        `${name} handled. Keep the rhythm.`,
        `Solid. Critical closed — next move.`,
      ],
    },
    "all-criticals-complete": {
      commander: [
        `All criticals down. Streak armored.`,
        `Criticals clear. Now stretch.`,
      ],
      balanced: [
        `Criticals complete. Streak holding.`,
        `All criticals closed. Push for stretch.`,
      ],
      supportive: [
        `All criticals done — streak protected.`,
        `Criticals closed. You earned the next push.`,
      ],
    },
    "threshold-crossed": {
      commander: [
        `${score}/100. Threshold cleared. Don't coast.`,
        `Line held at ${score}. Keep stacking.`,
      ],
      balanced: [
        `Score ${score} — threshold cleared. Hold it.`,
        `${score}/100. Above standard. Don't drift.`,
      ],
      supportive: [
        `${score}/100 — threshold reached. Strong.`,
        `Above the line at ${score}. Keep going.`,
      ],
    },
    "streak-at-risk": {
      commander: [
        `Streak exposed. Fix it now.`,
        `${streak}d on the line. ${missedCriticals[0] ?? "Open critical"} still down.`,
      ],
      balanced: [
        `Streak at risk — ${missedCriticals[0] ?? "critical"} still open.`,
        `${streak}-day streak in jeopardy. Close criticals.`,
      ],
      supportive: [
        `Streak's exposed — ${missedCriticals[0] ?? "one critical"} left.`,
        `${streak}d at risk. Handle the criticals.`,
      ],
    },
    "checkin-submitted": {
      commander: [
        `Check-in logged. ${score}/100. Move.`,
        `Logged at ${score}. Don't stop here.`,
      ],
      balanced: [
        `Check-in in. Score ${score}/${threshold} threshold.`,
        `Day logged at ${score}. Keep the line.`,
      ],
      supportive: [
        `Check-in noted. ${score}/100 today.`,
        `Logged ${score}/100. Solid effort.`,
      ],
    },
  };

  return { title: pick(banks[kind][tone]) };
}
