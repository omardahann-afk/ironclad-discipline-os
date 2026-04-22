// Per-user tutorial state. Tracks the auto walkthrough completion,
// first-tap "feature intro" status, and per-feature mini-tour status.
//
// Storage is localStorage, namespaced by the authenticated user id so
// multiple accounts on one device don't share tutorial progress.

import { supabase } from "../integrations/supabase/client";

export type FeatureTipKey =
  | "pastSessions"
  | "manualMode"
  | "trainLive"
  | "aiCoach"
  | "score"
  | "reports"
  | "schedule"
  | "food"
  | "analytics"
  | "weights"
  | "logout"
  // Pass A additions — match the structured rewrite.
  | "track"
  | "weeklySummary"
  | "activityTrend"
  | "streaks"
  | "recentActivity"
  | "profile"
  | "trainerMaterial"
  | "autoSync";

export type MiniTourKey =
  | "food"
  | "weights"
  | "progress"
  | "train"
  | "chat"
  | "watchSync";

export type TutorialState = {
  hasCompletedAutoWalkthrough: boolean;
  seenFeatureTips: Record<FeatureTipKey, boolean>;
  seenMiniTours: Record<MiniTourKey, boolean>;
};

const KEY_BASE = "ironclad:tutorial:v3";

let cachedUid: string | null = null;
let primed = false;

function suffix(): string {
  return cachedUid ? `:${cachedUid}` : ":anon";
}
function storageKey(): string {
  return KEY_BASE + suffix();
}

const DEFAULT: TutorialState = {
  hasCompletedAutoWalkthrough: false,
  seenFeatureTips: {
    pastSessions: false,
    manualMode: false,
    trainLive: false,
    aiCoach: false,
    score: false,
    reports: false,
    schedule: false,
    food: false,
    analytics: false,
    weights: false,
    logout: false,
    track: false,
    weeklySummary: false,
    activityTrend: false,
    streaks: false,
    recentActivity: false,
    profile: false,
    trainerMaterial: false,
    autoSync: false,
  },
  seenMiniTours: {
    food: false,
    weights: false,
    progress: false,
    train: false,
    chat: false,
    watchSync: false,
  },
};

function read(): TutorialState {
  if (typeof window === "undefined")
    return clone(DEFAULT);
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return clone(DEFAULT);
    const parsed = JSON.parse(raw) as Partial<TutorialState>;
    return {
      hasCompletedAutoWalkthrough: !!parsed.hasCompletedAutoWalkthrough,
      seenFeatureTips: {
        ...DEFAULT.seenFeatureTips,
        ...(parsed.seenFeatureTips || {}),
      },
      seenMiniTours: {
        ...DEFAULT.seenMiniTours,
        ...(parsed.seenMiniTours || {}),
      },
    };
  } catch {
    return clone(DEFAULT);
  }
}

function clone(s: TutorialState): TutorialState {
  return {
    hasCompletedAutoWalkthrough: s.hasCompletedAutoWalkthrough,
    seenFeatureTips: { ...s.seenFeatureTips },
    seenMiniTours: { ...s.seenMiniTours },
  };
}

function write(s: TutorialState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(), JSON.stringify(s));
    window.dispatchEvent(new CustomEvent("ironclad:tutorial-changed"));
  } catch {
    // ignore quota errors
  }
}

export async function primeTutorialUid(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    cachedUid = data.session?.user?.id ?? null;
  } catch {
    cachedUid = null;
  }
  primed = true;
}

export function isTutorialPrimed(): boolean {
  return primed;
}

export function getTutorialState(): TutorialState {
  return read();
}

export function hasCompletedAutoWalkthrough(): boolean {
  return read().hasCompletedAutoWalkthrough;
}
export function markAutoWalkthroughComplete(): void {
  const s = read();
  s.hasCompletedAutoWalkthrough = true;
  write(s);
}

export function hasSeenFeatureTip(key: FeatureTipKey): boolean {
  return !!read().seenFeatureTips[key];
}
export function markFeatureTipSeen(key: FeatureTipKey): void {
  const s = read();
  s.seenFeatureTips[key] = true;
  write(s);
}

export function hasSeenMiniTour(key: MiniTourKey): boolean {
  return !!read().seenMiniTours[key];
}
export function markMiniTourSeen(key: MiniTourKey): void {
  const s = read();
  s.seenMiniTours[key] = true;
  write(s);
}

export function resetAllTutorials(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(storageKey());
    window.dispatchEvent(new CustomEvent("ironclad:tutorial-changed"));
  } catch {
    // ignore
  }
}

export function replayAutoWalkthrough(): void {
  const s = read();
  s.hasCompletedAutoWalkthrough = false;
  write(s);
}
