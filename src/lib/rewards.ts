/**
 * Contextual reward spike copy. Pools are action-specific so the reinforcement
 * always matches what the operator just did. Each pool keeps 3-5 lines so we
 * still get healthy randomization without it sounding canned.
 *
 * Categories are inferred from the goal title/slug + state context (threshold
 * cross, streak save, critical close, etc.). When nothing matches we fall
 * back to the generic "control" pool.
 */
export type RewardCategory =
  | "training"
  | "fuel"
  | "hydration"
  | "sleep"
  | "mindset"
  | "deepwork"
  | "streak_saved"
  | "threshold_cleared"
  | "critical_closed"
  | "generic";

const POOLS: Record<RewardCategory, string[]> = {
  training: [
    "Good. Training is closed.",
    "Set logged. Body remembers.",
    "Reps in. That's the standard.",
    "Training secured. Recovery starts now.",
  ],
  fuel: [
    "Recovery secured.",
    "Fuel locked. Body has what it needs.",
    "Fed the system. Move on.",
    "Macro signed off. Next move.",
  ],
  hydration: [
    "Hydrated. Engine clean.",
    "Water in. Brain online.",
    "Cells topped up. Move.",
  ],
  sleep: [
    "Lights out logged. Hold the bedtime.",
    "Sleep window honored.",
    "Rest is part of the work. Logged.",
  ],
  mindset: [
    "Reset logged. Mind is yours again.",
    "Ten minutes well spent.",
    "Inner game tuned. Next move.",
  ],
  deepwork: [
    "Focus block closed. That's range.",
    "Deep work logged. Output earned.",
    "You held the chair. That's rare.",
  ],
  streak_saved: [
    "Line held.",
    "Streak protected. Don't waste it.",
    "Day saved. Stack another.",
  ],
  threshold_cleared: [
    "Threshold cleared.",
    "Day is secured. Raise the floor tomorrow.",
    "Above the line. Operator standard.",
  ],
  critical_closed: [
    "Critical closed. That was the lever.",
    "Hardest one done. Day softens now.",
    "Critical secured. Don't ease off.",
  ],
  generic: [
    "Good. That's control.",
    "That's how it's built.",
    "You execute. Remember that.",
    "Locked. Move to the next.",
    "Clean rep. Stack another.",
  ],
};

const TITLE_RULES: Array<{ test: RegExp; cat: RewardCategory }> = [
  { test: /\b(train|workout|gym|lift|run|cardio|exercise|movement|steps?)\b/i, cat: "training" },
  { test: /\b(fuel|meal|eat|nutrition|protein|diet|food)\b/i, cat: "fuel" },
  { test: /\b(water|hydrat)\b/i, cat: "hydration" },
  { test: /\b(sleep|bed|lights? out|rest)\b/i, cat: "sleep" },
  { test: /\b(meditat|breath|journal|reset|mindset|gratitud)\b/i, cat: "mindset" },
  { test: /\b(deep work|focus|study|read|write|build)\b/i, cat: "deepwork" },
];

export function categorizeGoal(title: string, slug?: string): RewardCategory {
  const hay = `${title} ${slug ?? ""}`;
  for (const rule of TITLE_RULES) {
    if (rule.test.test(hay)) return rule.cat;
  }
  return "generic";
}

function pick(pool: string[]): string {
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Build a contextual reward line for a goal completion. Higher-priority
 * categories (threshold cross, streak save, critical close) override the
 * goal's own category when the live state shifted.
 */
export function rewardForGoalCompletion(opts: {
  title: string;
  slug?: string;
  critical: boolean;
  thresholdJustCleared: boolean;
  streakJustSaved: boolean;
}): string {
  if (opts.thresholdJustCleared) return pick(POOLS.threshold_cleared);
  if (opts.streakJustSaved) return pick(POOLS.streak_saved);
  if (opts.critical) return pick(POOLS.critical_closed);
  return pick(POOLS[categorizeGoal(opts.title, opts.slug)]);
}

/** Direct pool access for non-goal events (e.g. live coach set logged). */
export function rewardForCategory(cat: RewardCategory): string {
  return pick(POOLS[cat]);
}
