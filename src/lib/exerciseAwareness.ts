// Exercise classification + form-aware cues + camera setup guidance.
// Pure functions — used by Live Coach to deliver context-relevant coaching.

export type ExerciseType =
  | "squat"
  | "bench"
  | "deadlift"
  | "overhead"
  | "row"
  | "pullup"
  | "pushup"
  | "lunge"
  | "plank"
  | "core"
  | "cardio"
  | "curl"
  | "generic";

export function detectExerciseType(name: string): ExerciseType {
  const n = name.toLowerCase();
  if (/(back squat|front squat|goblet squat|squat)/.test(n)) return "squat";
  if (/(bench press|bench)/.test(n)) return "bench";
  if (/(deadlift|rdl|romanian)/.test(n)) return "deadlift";
  if (/(overhead press|ohp|shoulder press|military press)/.test(n)) return "overhead";
  if (/(row|pull-down|pulldown)/.test(n)) return "row";
  if (/(pull-up|pullup|chin-up|chinup)/.test(n)) return "pullup";
  if (/(push-up|pushup|push up)/.test(n)) return "pushup";
  if (/(lunge|split squat|step-up|stepup)/.test(n)) return "lunge";
  if (/(plank|hollow hold)/.test(n)) return "plank";
  if (/(crunch|sit-up|situp|leg raise|ab|core)/.test(n)) return "core";
  if (/(run|jog|sprint|bike|row erg|jump rope|mountain climber|burpee)/.test(n)) return "cardio";
  if (/(curl)/.test(n)) return "curl";
  return "generic";
}

const FORM_CUES: Record<ExerciseType, string[]> = {
  squat: [
    "Chest up. Hit depth.",
    "Knees track over the toes.",
    "Drive through the whole foot.",
    "Brace the core. Stand tall.",
  ],
  bench: [
    "Control the bar down.",
    "Stay tight. Feet planted.",
    "Touch the chest. Press straight.",
    "Drive through the bench.",
  ],
  deadlift: [
    "Bar close. Lats engaged.",
    "Drive through the floor.",
    "Hips and shoulders rise together.",
    "Lockout. Don't hyperextend.",
  ],
  overhead: [
    "Brace the core. No layback.",
    "Press straight up. Bar over the ears.",
    "Squeeze the glutes.",
    "Control the descent.",
  ],
  row: [
    "Pull to the lower chest.",
    "Squeeze the shoulder blades.",
    "Don't yank. Control it.",
    "Stable spine. No swinging.",
  ],
  pullup: [
    "Full hang at the bottom.",
    "Chin clears the bar.",
    "Lats first. No kipping.",
    "Slow on the way down.",
  ],
  pushup: [
    "Tight core. Straight line.",
    "Full range. Chest to floor.",
    "Elbows at 45 degrees.",
    "Push the floor away.",
  ],
  lunge: [
    "Front knee tracks the toe.",
    "Drive through the front heel.",
    "Stay tall. No falling forward.",
    "Control the descent.",
  ],
  plank: [
    "Glutes squeezed. No sag.",
    "Breathe. Stay rigid.",
    "Shoulders over the elbows.",
    "Hold the line.",
  ],
  core: [
    "Slow and controlled.",
    "Press the lower back down.",
    "Exhale on the contraction.",
    "Quality reps. No momentum.",
  ],
  cardio: [
    "Steady breathing.",
    "Hold your pace.",
    "Eyes forward. Drive.",
    "Stay light on the feet.",
  ],
  curl: [
    "No swinging. Strict reps.",
    "Squeeze at the top.",
    "Slow on the way down.",
    "Elbows pinned.",
  ],
  generic: [
    "Control every rep.",
    "Stay tight.",
    "Don't rush it.",
    "Form first.",
  ],
};

export function pickFormCue(type: ExerciseType): string {
  const arr = FORM_CUES[type];
  return arr[Math.floor(Math.random() * arr.length)];
}

const CAMERA_SETUP: Record<ExerciseType, string> = {
  squat: "Side angle. Full body in frame. Feet to head visible.",
  bench: "Front-side angle. Bar path and elbows visible.",
  deadlift: "Side view. Bar, hips, and shoulders fully visible.",
  overhead: "Front-side angle. Bar path and shoulders visible.",
  row: "Side angle. Hips, back, and bar path visible.",
  pullup: "Front view. Full body. Bar visible at top of frame.",
  pushup: "Side angle. Full body. Hips and shoulders visible.",
  lunge: "Side angle. Both legs and torso in frame.",
  plank: "Side angle. Head to feet in a straight line.",
  core: "Side angle. Hips and torso visible.",
  cardio: "Wide angle. Capture full movement.",
  curl: "Side or front angle. Elbows and shoulders visible.",
  generic: "Side angle. Full body in frame. Steady camera.",
};

export function cameraSetupFor(type: ExerciseType): string {
  return CAMERA_SETUP[type];
}
