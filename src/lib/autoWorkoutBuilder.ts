// IRONCLAD auto-workout generator.
// Builds a tailored single-day session from the user's training prefs,
// score, and streak — no backend, no AI call. Deterministic, fast, premium.
//
// Used by "Train Live with IRONCLAD" mode so the user never has to ask the
// chat AI to produce a plan first.

import type { TrainingPrefs } from "./store";
import type { Exercise, WorkoutDay, WorkoutPlan } from "./workoutPlan";

type Context = {
  training: Partial<TrainingPrefs>;
  score: number; // 0..100, today's discipline score
  streak: number; // current streak in days
};

// Pick a focus that varies day-to-day so the same user doesn't get the same
// session two days in a row.
function focusForToday(): "full" | "push" | "pull" | "lower" {
  const seq: Array<"full" | "push" | "pull" | "lower"> = ["full", "push", "pull", "lower"];
  const dayIdx = new Date().getDay();
  return seq[dayIdx % seq.length];
}

// Time budget → number of working exercises.
function exerciseCount(minutes: number): number {
  if (minutes <= 20) return 3;
  if (minutes <= 35) return 4;
  if (minutes <= 50) return 5;
  return 6;
}

// Volume scaling based on experience.
function setsFor(experience: string): number {
  const e = experience.toLowerCase();
  if (e === "advanced") return 4;
  if (e === "intermediate") return 3;
  return 3;
}

function repsForGoal(goal: string): string {
  const g = goal.toLowerCase();
  if (g.includes("strength")) return "5";
  if (g.includes("muscle") || g.includes("hyper")) return "8-12";
  if (g.includes("fat") || g.includes("conditioning") || g.includes("endurance")) return "12-15";
  return "8-12"; // discipline / general
}

function restForGoal(goal: string): string {
  const g = goal.toLowerCase();
  if (g.includes("strength")) return "120s";
  if (g.includes("fat") || g.includes("conditioning")) return "45s";
  return "75s";
}

// Equipment pools per location.
const POOLS: Record<"gym" | "home" | "anywhere", Record<"push" | "pull" | "lower" | "core", string[]>> = {
  gym: {
    push: ["Bench Press", "Overhead Press", "Incline Dumbbell Press", "Dips"],
    pull: ["Barbell Row", "Pull-ups", "Lat Pulldown", "Face Pulls"],
    lower: ["Back Squat", "Romanian Deadlift", "Walking Lunges", "Leg Press"],
    core: ["Plank", "Hanging Leg Raise", "Cable Crunch"],
  },
  home: {
    push: ["Push-ups", "Pike Push-ups", "Decline Push-ups", "Dumbbell Press"],
    pull: ["Inverted Rows", "Pull-ups", "Resistance Band Rows", "Towel Rows"],
    lower: ["Bodyweight Squats", "Reverse Lunges", "Bulgarian Split Squat", "Single-leg Glute Bridge"],
    core: ["Plank", "Mountain Climbers", "Hollow Hold"],
  },
  anywhere: {
    push: ["Push-ups", "Pike Push-ups", "Decline Push-ups"],
    pull: ["Inverted Rows", "Pull-ups", "Towel Rows"],
    lower: ["Bodyweight Squats", "Reverse Lunges", "Jump Squats"],
    core: ["Plank", "Mountain Climbers", "Bicycle Crunches"],
  },
};

// Map a focus to a sequence of slots — keeps order coach-friendly.
function slotsForFocus(focus: "full" | "push" | "pull" | "lower"): Array<"push" | "pull" | "lower" | "core"> {
  switch (focus) {
    case "push":
      return ["push", "push", "pull", "core", "push", "core"];
    case "pull":
      return ["pull", "pull", "push", "core", "pull", "core"];
    case "lower":
      return ["lower", "lower", "lower", "core", "lower", "core"];
    case "full":
    default:
      return ["lower", "push", "pull", "lower", "core", "push"];
  }
}

function pickFromPool(pool: string[], used: Set<string>, seed: number): string {
  for (let i = 0; i < pool.length; i++) {
    const idx = (seed + i) % pool.length;
    const candidate = pool[idx];
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  return pool[seed % pool.length];
}

function normalizeLocation(raw: string): "gym" | "home" | "anywhere" {
  const l = raw.toLowerCase();
  if (l.includes("gym")) return "gym";
  if (l.includes("home")) return "home";
  return "anywhere";
}

// Add an intensity hook based on score/streak — IRONCLAD reads the room.
function intensityNote(score: number, streak: number): string {
  if (score < 40) return "Score is low. Earn it back here. No half reps.";
  if (streak >= 14) return `${streak}-day streak. Don't waste it — full effort.`;
  if (streak >= 5) return `Streak of ${streak} on the line. Hold the standard.`;
  return "First step today. Move with intent.";
}

export function buildAutoWorkout(ctx: Context): WorkoutPlan {
  const minutes =
    ctx.training.sessionMinutes && ctx.training.sessionMinutes > 0
      ? ctx.training.sessionMinutes
      : 30;
  const goal = ctx.training.goal || "discipline";
  const experience = ctx.training.experience || "any";
  const location = normalizeLocation(ctx.training.location || "anywhere");
  const focus = focusForToday();
  const sets = setsFor(experience);
  const reps = repsForGoal(goal);
  const rest = restForGoal(goal);
  const count = exerciseCount(minutes);

  const slots = slotsForFocus(focus).slice(0, count);
  const pool = POOLS[location];
  const used = new Set<string>();
  const seed = new Date().getDate(); // shifts daily

  const exercises: Exercise[] = slots.map((slot, i) => {
    const name = pickFromPool(pool[slot], used, seed + i);
    return {
      name,
      sets,
      reps,
      rest,
      weight: location === "gym" ? "moderate" : "bodyweight",
      notes: cueFor(name),
    };
  });

  const day: WorkoutDay = {
    day: focusLabel(focus),
    focus: focusBlurb(focus),
    exercises,
  };

  return {
    title: "IRONCLAD Tailored Session",
    goal,
    weeks: 1,
    sessionMinutes: minutes,
    location,
    experience,
    progression:
      "Add a rep or 2.5kg per set each week. Once every set clears the top of range with crisp form, advance the variation.",
    days: [day],
    nextAction: intensityNote(ctx.score, ctx.streak),
  };
}

function focusLabel(f: "full" | "push" | "pull" | "lower"): string {
  switch (f) {
    case "push":
      return "Push Day";
    case "pull":
      return "Pull Day";
    case "lower":
      return "Lower Body";
    default:
      return "Full Body";
  }
}

function focusBlurb(f: "full" | "push" | "pull" | "lower"): string {
  switch (f) {
    case "push":
      return "Pressing strength + supporting volume.";
    case "pull":
      return "Back, biceps, posterior chain.";
    case "lower":
      return "Legs and posterior chain. Build the base.";
    default:
      return "Hit the whole body. Move with intent.";
  }
}

function cueFor(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("squat")) return "Chest tall. Hit depth. Drive through the floor.";
  if (n.includes("deadlift") || n.includes("rdl")) return "Bar close. Hips and chest rise together.";
  if (n.includes("bench")) return "Tight back. Touch chest. Press straight.";
  if (n.includes("overhead") || n.includes("press")) return "Brace core. Bar over ears at lockout.";
  if (n.includes("row")) return "Pull to lower chest. Squeeze blades.";
  if (n.includes("pull-up") || n.includes("pullup")) return "Full hang. Chin over the bar.";
  if (n.includes("push-up") || n.includes("pushup")) return "Tight core. Chest to floor.";
  if (n.includes("lunge")) return "Front knee tracks toe. Drive through the heel.";
  if (n.includes("plank")) return "Glutes squeezed. Hold the line.";
  return "Control every rep. Form first.";
}
