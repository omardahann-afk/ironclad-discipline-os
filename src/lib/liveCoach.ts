// IRONCLAD Live Coach — session state machine + cue library.
// Pure logic, no React. Drives the live coaching screen.

import type { Exercise, WorkoutPlan, WorkoutDay } from "./workoutPlan";

export type CoachPhase =
  | "idle"
  | "intro" // workout starting
  | "preset" // about to start a set
  | "active" // mid-set
  | "rest" // resting between sets
  | "transition" // moving to next exercise
  | "done"; // workout complete

export type SessionState = {
  phase: CoachPhase;
  exerciseIndex: number; // index into day.exercises
  setIndex: number; // 0-based
  totalSets: number; // for current exercise
  restSecondsRemaining: number;
  presetSecondsRemaining: number; // countdown before set starts
};

export function parseRestSeconds(rest: string): number {
  if (!rest) return 60;
  const s = rest.toLowerCase().trim();
  // "90s", "60s"
  const sec = s.match(/(\d+)\s*s/);
  if (sec) return parseInt(sec[1], 10);
  // "2m", "1.5 min"
  const min = s.match(/([\d.]+)\s*m/);
  if (min) return Math.round(parseFloat(min[1]) * 60);
  // bare number → seconds
  const bare = s.match(/^(\d+)$/);
  if (bare) return parseInt(bare[1], 10);
  return 60;
}

export function parseRepTarget(reps: string): { kind: "count" | "time" | "amrap"; value: number; raw: string } {
  if (!reps) return { kind: "count", value: 10, raw: "10" };
  const s = reps.toLowerCase().trim();
  if (s.includes("amrap") || s.includes("max")) return { kind: "amrap", value: 0, raw: reps };
  const time = s.match(/(\d+)\s*s/);
  if (time) return { kind: "time", value: parseInt(time[1], 10), raw: reps };
  // "8-12" → use upper bound for cueing
  const range = s.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (range) return { kind: "count", value: parseInt(range[2], 10), raw: reps };
  const num = s.match(/(\d+)/);
  if (num) return { kind: "count", value: parseInt(num[1], 10), raw: reps };
  return { kind: "count", value: 10, raw: reps };
}

// ---- CUE LIBRARY ----

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

export const cues = {
  workoutStart: (planTitle: string) => [
    `Live coach engaged. ${planTitle}. Lock in.`,
    `IRONCLAD on the line. Phones down. Time to work.`,
    `Session live. No excuses today. Let's move.`,
  ],

  exerciseIntro: (ex: Exercise) => {
    const target = `${ex.sets} sets of ${ex.reps}`;
    return [
      `Up next: ${ex.name}. ${target}.`,
      `${ex.name}. ${ex.sets} sets. Don't waste reps.`,
      `Setting up ${ex.name}. ${target}. Get tight.`,
    ];
  },

  preset: (setNum: number, totalSets: number) => [
    `Set ${setNum} of ${totalSets}. Ready.`,
    `Set ${setNum}. Take your stance.`,
    `Brace up. Set ${setNum} incoming.`,
  ],

  countdown: (seconds: number) => `${seconds}.`,

  goCue: () => [
    "Go. Start the set.",
    "Begin. Control every rep.",
    "Move. Stay tight.",
    "Lift. Own the bar.",
  ],

  midSet: () => [
    "Control the rep.",
    "Stay tight.",
    "Don't rush it.",
    "Breathe through it.",
    "Form first.",
    "Drive through the floor.",
    "Squeeze.",
  ],

  repsLeft: (n: number) => {
    if (n === 1) return "Last one. Make it clean.";
    if (n === 2) return "Two reps left. Don't break.";
    if (n === 3) return "Three more. Finish strong.";
    return `${n} reps left.`;
  },

  setEnd: () => ["Rack it. Good work.", "Set down. Reset.", "Done. Recover."],

  restStart: (seconds: number) => [
    `Rest. ${seconds} seconds. Breathe.`,
    `Recover. ${seconds} on the clock.`,
    `Down. ${seconds} seconds. Stay sharp.`,
  ],

  restMid: () => ["Stay loose.", "Breathe deep.", "Eyes on the next set."],

  restWarn: (seconds: number) => `${seconds} seconds. Get ready.`,

  restEnd: () => ["Rest over. Back to work.", "Time. Stand up.", "Reset. Go again."],

  exerciseDone: (ex: Exercise) => [
    `${ex.name}. Done. Move on.`,
    `${ex.name} closed. No celebration.`,
    `Exercise complete. Stay in it.`,
  ],

  workoutEnd: () => [
    "Session complete. You showed up. That's the line.",
    "Done. Log it. Eat. Sleep. Tomorrow we go again.",
    "Workout closed. Discipline held. Out.",
  ],
};

export function pickCue(category: keyof typeof cues, ...args: unknown[]): string {
  const fn = cues[category] as (...a: unknown[]) => string | string[];
  const r = fn(...args);
  return Array.isArray(r) ? pick(r) : r;
}

// ---- INITIAL STATE ----

export function buildInitialSession(day: WorkoutDay): SessionState {
  const first = day.exercises[0];
  return {
    phase: "idle",
    exerciseIndex: 0,
    setIndex: 0,
    totalSets: first?.sets ?? 0,
    restSecondsRemaining: 0,
    presetSecondsRemaining: 0,
  };
}

export function getCurrentExercise(day: WorkoutDay, s: SessionState): Exercise | null {
  return day.exercises[s.exerciseIndex] ?? null;
}

export function getNextExercise(day: WorkoutDay, s: SessionState): Exercise | null {
  return day.exercises[s.exerciseIndex + 1] ?? null;
}

// Pull a quick day descriptor for header/title
export function describePlanDay(plan: WorkoutPlan, dayIndex: number): string {
  const d = plan.days[dayIndex];
  return d ? d.day : "Session";
}
