// Helpers for launching the Live Coach from anywhere in the app.
// Two distinct entry modes:
//   1) startLiveCoach(plan)        — explicit plan-based session (chat-built plans, manual builder, etc.)
//   2) startAutoLiveCoach(ctx)     — IRONCLAD generates a tailored session
//   3) openManualBuilder()         — surface the "build your workout" screen; once the
//                                    user completes it, the builder calls startLiveCoach(plan)
//                                    so the SAME engine drives the session.

import type { WorkoutPlan, WorkoutDay } from "./workoutPlan";
import type { TrainingPrefs } from "./store";
import { buildAutoWorkout } from "./autoWorkoutBuilder";

const STORAGE_KEY = "ironclad:livecoach:session";
const MANUAL_BUILDER_KEY = "ironclad:livecoach:manual-builder";
const FIRST_RUN_KEY = "ironclad:livecoach:seen-hint";

export function startLiveCoach(plan: WorkoutPlan, dayIndex = 0) {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(MANUAL_BUILDER_KEY);
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ plan, dayIndex }),
  );
}

// Mark the next /livecoach visit as "show the manual workout builder first".
// The builder is what the user fills in to define their custom workout.
// Once submitted, the builder calls startLiveCoach() with their custom plan,
// which routes the session through the SAME engine as Auto Train.
export function openManualBuilder() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.setItem(MANUAL_BUILDER_KEY, "1");
}

export function isManualBuilderPending(): boolean {
  if (typeof window === "undefined") return false;
  return sessionStorage.getItem(MANUAL_BUILDER_KEY) === "1";
}

export function clearManualBuilder() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(MANUAL_BUILDER_KEY);
}

export function clearLiveCoachLaunchState() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(MANUAL_BUILDER_KEY);
}

// Legacy compatibility — older callers expected isManualSessionPending(); we
// keep these exported so any straggler import still type-checks. They map to
// the new builder flow.
export const isManualSessionPending = isManualBuilderPending;
export const startManualLiveCoach = openManualBuilder;
export const clearManualSession = clearManualBuilder;

export function markHintSeen() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FIRST_RUN_KEY, "1");
  } catch {
    // ignore
  }
}

export function hasSeenHint(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return localStorage.getItem(FIRST_RUN_KEY) === "1";
  } catch {
    return true;
  }
}

// Launch the IRONCLAD-tailored auto session. This is the premium
// "Train Live with IRONCLAD" path.
export function startAutoLiveCoach(ctx: {
  training?: Partial<TrainingPrefs>;
  score?: number;
  streak?: number;
}) {
  const plan = buildAutoWorkout({
    training: ctx.training ?? {},
    score: typeof ctx.score === "number" ? ctx.score : 0,
    streak: typeof ctx.streak === "number" ? ctx.streak : 0,
  });
  startLiveCoach(plan, 0);
  return plan;
}

// Build a context-aware default session so users can fire Live Coach
// without having to ask the AI to build a plan first.
export function buildDefaultSession(prefs?: Partial<TrainingPrefs>): WorkoutPlan {
  const goal = (prefs?.goal || "discipline").toLowerCase();
  const location = (prefs?.location || "anywhere").toLowerCase();
  const minutes = prefs?.sessionMinutes && prefs.sessionMinutes > 0 ? prefs.sessionMinutes : 25;

  const fullBody: WorkoutDay = {
    day: "Quick Session",
    focus: "Full body — minimal equipment, maximum intent.",
    exercises: [
      {
        name: "Bodyweight Squats",
        sets: 3,
        reps: "15",
        rest: "45s",
        weight: "bodyweight",
        notes: "Chest tall. Knees track toes. Control the descent.",
      },
      {
        name: "Push-ups",
        sets: 3,
        reps: "10-15",
        rest: "60s",
        weight: "bodyweight",
        notes: "Tight core. Full range. Drop to knees if form breaks.",
      },
      {
        name: "Reverse Lunges",
        sets: 3,
        reps: "10 each",
        rest: "45s",
        weight: "bodyweight",
        notes: "Step back, drive through front heel.",
      },
      {
        name: "Plank Hold",
        sets: 3,
        reps: "30s",
        rest: "30s",
        weight: "bodyweight",
        notes: "Glutes squeezed. No sagging hips.",
      },
      {
        name: "Mountain Climbers",
        sets: 2,
        reps: "30s",
        rest: "45s",
        weight: "bodyweight",
        notes: "Steady pace. Keep hips low.",
      },
    ],
  };

  return {
    title: "IRONCLAD Quick Session",
    goal,
    weeks: 1,
    sessionMinutes: minutes,
    location,
    experience: prefs?.experience || "any",
    progression:
      "Add 1-2 reps per set each week. Once you clear the top of every range with crisp form, add a round.",
    days: [fullBody],
    nextAction: "Tap START. Move through every set. No skipping.",
  };
}
