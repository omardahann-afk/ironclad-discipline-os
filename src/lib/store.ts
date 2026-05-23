import { createContext, useContext } from "react";
import type { Meal } from "./nutrition";

const PERSIST_KEY = "ironclad_persist";

type PersistedFields = Pick<
  AppState,
  "onboarded" | "lastLockInDate" | "name" | "mission" | "currentStreak" | "bestStreak" | "startDate" | "tone" | "threshold"
>;

function hydrateFromStorage(): Partial<PersistedFields> {
  try {
    const raw = localStorage.getItem(PERSIST_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedFields>;
  } catch {
    return {};
  }
}

export function persistToStorage(state: AppState) {
  try {
    const fields: PersistedFields = {
      onboarded: state.onboarded,
      lastLockInDate: state.lastLockInDate,
      name: state.name,
      mission: state.mission,
      currentStreak: state.currentStreak,
      bestStreak: state.bestStreak,
      startDate: state.startDate,
      tone: state.tone,
      threshold: state.threshold,
    };
    localStorage.setItem(PERSIST_KEY, JSON.stringify(fields));
  } catch {
    // ignore
  }
}

export type AiTone = "commander" | "balanced" | "supportive";

export type Goal = {
  id: string;
  title: string;
  target: string;
  weight: number; // points out of 100
  critical: boolean;
  completed: boolean;
  icon: string; // lucide name
};

export type ChatMessage = {
  id: string;
  role: "user" | "ai";
  content: string;
  timestamp: number;
  plan?: unknown; // WorkoutPlan; kept loose to avoid circular type import
};

export type TrainingPrefs = {
  goal: string; // "fat loss" | "muscle gain" | "discipline" | "" (unset)
  experience: string; // "beginner" | "intermediate" | "advanced" | ""
  sessionMinutes: number; // 20 | 45 | 60 | custom
  location: string; // "gym" | "home" | "hybrid" | ""
};

export type AppState = {
  onboarded: boolean;
  name: string;
  mission: string;
  tone: AiTone;
  threshold: number;
  goals: Goal[];
  currentStreak: number;
  bestStreak: number;
  scoreHistory: { day: string; score: number }[];
  messages: ChatMessage[];
  lastLockInDate: string | null; // YYYY-MM-DD of last lock-in
  startDate: string; // YYYY-MM-DD when user onboarded — drives day count
  training: TrainingPrefs;
  meals: Meal[];
};

export const defaultGoals: Goal[] = [
  { id: "wake", title: "Wake-up", target: "05:30", weight: 10, critical: true, completed: false, icon: "Sunrise" },
  { id: "sleep", title: "Sleep", target: "7h by 23:00", weight: 15, critical: true, completed: false, icon: "Moon" },
  { id: "gym", title: "Train", target: "60 min", weight: 20, critical: true, completed: false, icon: "Dumbbell" },
  { id: "work", title: "Deep Work", target: "4 hours", weight: 20, critical: false, completed: false, icon: "Target" },
  { id: "read", title: "Read", target: "20 pages", weight: 10, critical: false, completed: false, icon: "BookOpen" },
  { id: "diet", title: "Diet & Water", target: "Clean / 3L", weight: 15, critical: false, completed: false, icon: "Droplets" },
  { id: "custom", title: "No Phone Before Noon", target: "Discipline", weight: 10, critical: false, completed: false, icon: "ShieldCheck" },
];

export const initialMessages: ChatMessage[] = [
  {
    id: "m1",
    role: "ai",
    content: "You opened the app. Good. That's the easy part. Now lock in the day. What's the first move?",
    timestamp: Date.now() - 1000 * 60 * 60 * 2,
  },
];

export const initialState: AppState = {
  onboarded: false,
  name: "",
  mission: "",
  tone: "commander",
  threshold: 75,
  goals: defaultGoals,
  currentStreak: 0,
  bestStreak: 0,
  scoreHistory: [
    { day: "Mon", score: 82 },
    { day: "Tue", score: 91 },
    { day: "Wed", score: 68 },
    { day: "Thu", score: 88 },
    { day: "Fri", score: 95 },
    { day: "Sat", score: 74 },
    { day: "Sun", score: 0 }, // today, builds live
  ],
  messages: initialMessages,
  lastLockInDate: null,
  startDate: new Date().toISOString().slice(0, 10),
  training: { goal: "", experience: "", sessionMinutes: 45, location: "" },
  meals: [],
};

// Hydrate persisted fields on top of defaults
Object.assign(initialState, hydrateFromStorage());

export const todayStr = () => new Date().toISOString().slice(0, 10);

export const yesterdayStr = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
};

export const dayCount = (startDate: string) => {
  const start = new Date(startDate + "T00:00:00");
  const now = new Date(todayStr() + "T00:00:00");
  const diff = Math.floor((now.getTime() - start.getTime()) / 86400000);
  return Math.max(1, diff + 1);
};

export type Ctx = {
  state: AppState;
  setState: React.Dispatch<React.SetStateAction<AppState>>;
};

export const AppCtx = createContext<Ctx | null>(null);

export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error("AppCtx missing");
  return c;
};

export const computeScore = (goals: Goal[]) =>
  goals.reduce((sum, g) => sum + (g.completed ? g.weight : 0), 0);

export const totalPossible = (goals: Goal[]) =>
  goals.reduce((sum, g) => sum + g.weight, 0);

// Best next action: highest-weight incomplete CRITICAL goal first, then highest-weight incomplete goal overall.
export const nextMove = (goals: Goal[]): Goal | null => {
  const open = goals.filter((g) => !g.completed);
  if (!open.length) return null;
  const criticals = open.filter((g) => g.critical).sort((a, b) => b.weight - a.weight);
  if (criticals.length) return criticals[0];
  return [...open].sort((a, b) => b.weight - a.weight)[0];
};

export const streakHeld = (goals: Goal[], threshold: number) => {
  const score = computeScore(goals);
  const criticalsDone = goals.filter((g) => g.critical).every((g) => g.completed);
  return score >= threshold && criticalsDone;
};

export const aiReply = (tone: AiTone, userMsg: string, score: number, streak: number, missed: string[]): string => {
  const m = userMsg.toLowerCase();
  const missedTxt = missed.length ? missed.slice(0, 2).join(" and ") : "nothing";

  if (tone === "commander") {
    if (m.includes("tired") || m.includes("can't") || m.includes("cant")) {
      return `Tired isn't a reason. It's a test. Score: ${score}. Streak: ${streak}. Missed: ${missedTxt}. Move.`;
    }
    if (m.includes("done") || m.includes("did")) {
      return `Logged. Don't celebrate. Close the loop on ${missedTxt}. Then rest.`;
    }
    return `Stop talking. Execute. ${missed.length ? `${missedTxt} is still open.` : "All criticals clear. Keep the line."}`;
  }
  if (tone === "supportive") {
    return `I hear you. You're at ${score}/100 with a ${streak}-day streak — that's real. ${missed.length ? `Let's close out ${missedTxt} together.` : "You've handled the criticals. Be proud."}`;
  }
  return `Score ${score}/100. Streak ${streak}. ${missed.length ? `Open: ${missedTxt}. Pick one and do it now.` : "Criticals done. Hold the line."}`;
};
