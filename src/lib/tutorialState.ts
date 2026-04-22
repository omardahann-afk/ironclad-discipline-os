// Per-user tutorial state. Tracks the auto walkthrough completion and
// first-tap "feature intro" status for each guided feature.
//
// Storage is localStorage, namespaced by the authenticated user id so
// multiple accounts on one device don't share tutorial progress.
// Structure mirrors `onboardingState.ts` so back-end sync can be added
// later without rewriting consumers.

import { supabase } from "../integrations/supabase/client";

export type FeatureTipKey =
  | "pastSessions"
  | "manualMode"
  | "trainLive"
  | "aiCoach"
  | "score"
  | "reports";

export type TutorialState = {
  hasCompletedAutoWalkthrough: boolean;
  seenFeatureTips: Record<FeatureTipKey, boolean>;
};

const KEY_BASE = "ironclad:tutorial:v1";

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
  },
};

function read(): TutorialState {
  if (typeof window === "undefined") return { ...DEFAULT, seenFeatureTips: { ...DEFAULT.seenFeatureTips } };
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return { ...DEFAULT, seenFeatureTips: { ...DEFAULT.seenFeatureTips } };
    const parsed = JSON.parse(raw) as Partial<TutorialState>;
    return {
      hasCompletedAutoWalkthrough: !!parsed.hasCompletedAutoWalkthrough,
      seenFeatureTips: {
        ...DEFAULT.seenFeatureTips,
        ...(parsed.seenFeatureTips || {}),
      },
    };
  } catch {
    return { ...DEFAULT, seenFeatureTips: { ...DEFAULT.seenFeatureTips } };
  }
}

function write(s: TutorialState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(), JSON.stringify(s));
    // Notify in-tab listeners (storage event only fires across tabs).
    window.dispatchEvent(new CustomEvent("ironclad:tutorial-changed"));
  } catch {
    // ignore quota errors
  }
}

// Resolve current user id once and cache. Safe to call multiple times.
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
