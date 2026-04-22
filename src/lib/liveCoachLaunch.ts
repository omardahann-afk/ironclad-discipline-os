// Helpers for launching the Live Coach from anywhere in the app.
// Generates a sensible default workout when the user hasn't built a plan yet,
// so Live Coach can be entered standalone — not gated by chat or plans.

import type { WorkoutPlan, WorkoutDay } from "./workoutPlan";
import type { TrainingPrefs } from "./store";

const STORAGE_KEY = "ironclad:livecoach:session";
const FIRST_RUN_KEY = "ironclad:livecoach:seen-hint";

export function startLiveCoach(plan: WorkoutPlan, dayIndex = 0) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ plan, dayIndex }),
  );
}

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
