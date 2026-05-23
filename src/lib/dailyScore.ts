/**
 * IRONCLAD action-based daily score (0–100).
 *
 * Replaces the old goal-weighted scoring with a deterministic, transparent
 * formula tied to real user actions during the day:
 *
 *   +25  workout completed today
 *   +15  meals logged today (any meal counts; cap once)
 *   +10  active streak (currentStreak >= 1)
 *   -10  inactive (>6h since last action)
 *   -15  missed workout window (after 18:00 with no workout logged)
 *
 * Capped to [0, 100]. Pure functions only — safe in any runtime.
 */

import type { Meal } from "./nutrition";
import type { ActionResult } from "./actionLog";

export type ScoreInputs = {
  /** any synced or live workout finished today */
  workoutToday: boolean;
  /** at least one meal logged for today */
  mealsToday: number;
  /** current streak in days */
  currentStreak: number;
  /** ms epoch of the most recent meaningful action (workout, meal, lock-in, etc) */
  lastActionAt: number | null;
  /** ms epoch "now" for testability */
  now?: number;
};

export type ScoreBreakdown = {
  total: number; // capped 0-100
  raw: number; // uncapped, for debugging
  parts: {
    label: string;
    value: number; // signed
    earned: boolean;
  }[];
  status: "ON TRACK" | "AT RISK" | "SLIPPING";
};

const WORKOUT_BONUS = 25;
const MEALS_BONUS = 15;
const STREAK_BONUS = 10;
const INACTIVITY_PENALTY = -10;
const MISSED_WINDOW_PENALTY = -15;

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const WORKOUT_WINDOW_HOUR = 20; // after 8pm with no workout = missed

export function computeDailyScore(inputs: ScoreInputs): ScoreBreakdown {
  const now = inputs.now ?? Date.now();
  const hour = new Date(now).getHours();

  const workout = inputs.workoutToday ? WORKOUT_BONUS : 0;
  const meals = inputs.mealsToday > 0 ? MEALS_BONUS : 0;
  const streak = inputs.currentStreak >= 1 ? STREAK_BONUS : 0;

  const inactive =
    inputs.lastActionAt !== null && now - inputs.lastActionAt > SIX_HOURS_MS
      ? INACTIVITY_PENALTY
      : 0;

  const missedWindow =
    !inputs.workoutToday && hour >= WORKOUT_WINDOW_HOUR ? MISSED_WINDOW_PENALTY : 0;

  // Baseline: every operator gets 50 just for showing up that day.
  // The bonuses + penalties move them up and down from there.
  const BASELINE = 50;
  const raw = BASELINE + workout + meals + streak + inactive + missedWindow;
  const total = Math.max(0, Math.min(100, raw));

  const status: ScoreBreakdown["status"] =
    total >= 70 ? "ON TRACK" : total >= 40 ? "AT RISK" : "SLIPPING";

  return {
    total,
    raw,
    status,
    parts: [
      { label: "Baseline", value: BASELINE, earned: true },
      { label: "Workout (+25)", value: workout, earned: !!workout },
      { label: "Meals (+15)", value: meals, earned: !!meals },
      { label: "Streak (+10)", value: streak, earned: !!streak },
      { label: "Inactivity (-10)", value: inactive, earned: !!inactive },
      { label: "Missed window (-15)", value: missedWindow, earned: !!missedWindow },
    ],
  };
}

/** Decide the most useful next move for the operator. Deterministic. */
export type NextMoveTarget =
  | { route: "/livecoach"; label: "Start Workout"; reason: string }
  | { route: "/food"; label: "Log a Meal"; reason: string }
  | { route: "/chat"; label: "Talk to Coach"; reason: string }
  | { route: "/progress"; label: "Review Progress"; reason: string };

export function decideNextMove(inputs: {
  workoutToday: boolean;
  mealsToday: number;
  lastActionAt: number | null;
  now?: number;
}): NextMoveTarget {
  const now = inputs.now ?? Date.now();
  if (!inputs.workoutToday) {
    return {
      route: "/livecoach",
      label: "Start Workout",
      reason: "Complete before 8 PM to earn +25 pts.",
    };
  }
  if (inputs.mealsToday === 0) {
    return {
      route: "/food",
      label: "Log a Meal",
      reason: "Log a meal to earn +15 pts.",
    };
  }
  const idleMs = inputs.lastActionAt ? now - inputs.lastActionAt : Infinity;
  if (idleMs > SIX_HOURS_MS) {
    return {
      route: "/chat",
      label: "Talk to Coach",
      reason: "You've been quiet. Reset.",
    };
  }
  return {
    route: "/progress",
    label: "Review Progress",
    reason: "Day is held. Confirm the line.",
  };
}

/** Helper: given the action log, find the latest action timestamp. */
export function lastActionTimestamp(actions: ActionResult[]): number | null {
  if (!actions.length) return null;
  return actions.reduce((max, a) => (a.at > max ? a.at : max), 0) || null;
}

/** Helper: did a workout-related action happen today? */
export function workoutLoggedToday(
  actions: ActionResult[],
  todayISO: string,
): boolean {
  const start = new Date(todayISO + "T00:00:00").getTime();
  const end = start + 24 * 60 * 60 * 1000;
  return actions.some(
    (a) =>
      a.at >= start &&
      a.at < end &&
      (a.type === "ended_session" ||
        a.type === "workout_logged" ||
        a.type === "synced_workout") &&
      a.success,
  );
}

/** Helper: number of meals logged today. */
export function mealsToday(meals: Meal[], todayISO: string): number {
  return meals.filter((m) => m.date === todayISO).length;
}
