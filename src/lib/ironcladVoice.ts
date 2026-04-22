/**
 * IRONCLAD voice system.
 *
 * Centralised, rotating, score-aware lines that the app uses to inject
 * emotional intensity wherever a static label used to live. Also exposes
 * the AI mode resolver (DEFAULT / COMMANDER / ANALYST) used by the chat
 * route. Pure functions — safe in any runtime (no DOM, no storage).
 */

export type AiMode = "default" | "commander" | "analyst";
export type ScoreBand = "low" | "mid" | "threshold" | "high";

export type IntensityInput = {
  score: number;
  threshold: number;
  missedCriticals: number;
  /** rotation seed (e.g. day index) so the same screen doesn't show the same line forever */
  seed?: number;
};

const LOW: string[] = [
  "You're slipping.",
  "This is where people fall off.",
  "Score collapsing. Intervene.",
  "Civilians quit here. Operators don't.",
];

const MID: string[] = [
  "You're close. Don't waste it.",
  "Threshold within reach. Move.",
  "One critical away from secured.",
  "Don't stall now. Push through.",
];

const THRESHOLD: string[] = [
  "Threshold cleared. Now prove it.",
  "Day is secured. Don't coast.",
  "Standard met. Stack the next rep.",
  "Locked. Add to the lead.",
];

const HIGH: string[] = [
  "You're ahead. Finish strong.",
  "High score in reach. Close it out.",
  "This is operator territory.",
  "Hold the line. Then raise it.",
];

const CRITICAL_MISS: string[] = [
  "You skipped a critical. That costs you.",
  "Critical open. Score capped until you close it.",
  "A critical task is bleeding points. Fix it.",
];

export function bandFor({ score, threshold }: { score: number; threshold: number }): ScoreBand {
  if (score >= threshold + 10) return "high";
  if (score >= threshold) return "threshold";
  if (score >= threshold * 0.8) return "mid";
  return "low";
}

/**
 * Pick a single intensity line. Critical-miss messaging takes priority
 * when a critical is open AND the operator is not already at HIGH.
 */
export function intensityLine(input: IntensityInput): string {
  const band = bandFor(input);
  const seed = input.seed ?? 0;

  if (input.missedCriticals > 0 && band !== "high") {
    return CRITICAL_MISS[seed % CRITICAL_MISS.length];
  }
  const pool =
    band === "low" ? LOW : band === "mid" ? MID : band === "threshold" ? THRESHOLD : HIGH;
  return pool[seed % pool.length];
}

/** Stable per-day rotation seed so the line changes daily but not every render. */
export function dailySeed(date = new Date()): number {
  const epoch = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.floor(epoch / 86_400_000);
}

// ----- Fuel system messaging -----

export type FuelInput = {
  meals: number;
  calories: number;
  protein_g: number;
};

export type FuelStatus = {
  /** "OK" | "LOW PROTEIN" | "CRITICAL" */
  level: "ok" | "low_protein" | "critical";
  headline: string;
  detail: string;
  /** Up to 3 short consequence bullets — what fails if ignored. */
  consequences: string[];
  /** One-line "what happens if ignored" punch. */
  ifIgnored: string;
};

export function fuelStatus({ meals, calories, protein_g }: FuelInput): FuelStatus {
  if (meals === 0 || calories === 0) {
    return {
      level: "critical",
      headline: "Fuel missing",
      detail: "System unfueled · score at risk",
      consequences: [
        "Recovery stalls — yesterday's training doesn't compound",
        "Training output drops — strength + focus collapse by afternoon",
        "Score ceiling capped — Fuel goal stays open",
      ],
      ifIgnored: "Skip fuel today and tomorrow's session is borrowed energy.",
    };
  }
  if (protein_g < 60) {
    return {
      level: "low_protein",
      headline: `${calories} kcal`,
      detail: `Recovery compromised · only ${protein_g}g protein`,
      consequences: [
        "Muscle repair under-supplied — gains leak overnight",
        `Need ${Math.max(60 - protein_g, 0)}g more protein to clear the floor`,
      ],
      ifIgnored: "Low protein = soft recovery. Add a protein-led meal now.",
    };
  }
  return {
    level: "ok",
    headline: `${calories} kcal`,
    detail: `${protein_g}g protein · ${meals} meal${meals === 1 ? "" : "s"}`,
    consequences: [],
    ifIgnored: "",
  };
}

// ----- AI mode auto-resolver -----

export type ModeContext = {
  score: number;
  threshold: number;
  /** true when the user is reviewing reports / report detail screen */
  isReportView?: boolean;
  /** explicit user override — wins if set */
  override?: AiMode | null;
};

export function resolveAiMode(ctx: ModeContext): AiMode {
  if (ctx.override) return ctx.override;
  if (ctx.isReportView) return "analyst";
  if (ctx.score < ctx.threshold) return "commander";
  return "default";
}

// ----- Share trigger detection -----

export type ShareTriggerKind =
  | "threshold_cleared"
  | "high_score"
  | "streak_milestone"
  | null;

export type ShareTriggerInput = {
  score: number;
  threshold: number;
  currentStreak: number;
  /** previous score / streak so we only fire on the transition, not on every render */
  previousScore?: number;
  previousStreak?: number;
};

const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 365];

export function detectShareTrigger(input: ShareTriggerInput): ShareTriggerKind {
  const { score, threshold, currentStreak, previousScore, previousStreak } = input;

  // Streak milestones — fire when crossing the threshold upward.
  if (typeof previousStreak === "number" && previousStreak < currentStreak) {
    if (STREAK_MILESTONES.includes(currentStreak)) return "streak_milestone";
  }

  // High score — only on the upward crossing into 90+.
  if (score >= 90 && (previousScore === undefined || previousScore < 90)) {
    return "high_score";
  }
  // Threshold cleared — only on the upward crossing.
  if (
    score >= threshold &&
    (previousScore === undefined || previousScore < threshold)
  ) {
    return "threshold_cleared";
  }
  return null;
}

export function shareTriggerCopy(kind: NonNullable<ShareTriggerKind>, streak: number): {
  title: string;
  subtitle: string;
} {
  switch (kind) {
    case "threshold_cleared":
      return {
        title: "Threshold Cleared",
        subtitle: "Day secured. Capture it.",
      };
    case "high_score":
      return {
        title: "IRONCLAD Day Complete",
        subtitle: "Top-tier execution. Share the proof.",
      };
    case "streak_milestone":
      return {
        title: `${streak}-Day Streak`,
        subtitle: "Operators execute. Civilians hesitate.",
      };
  }
}
