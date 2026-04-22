// IRONCLAD identity / commitment / walkthrough storage.
// Lightweight per-device localStorage. Scoped per-user where possible so
// switching accounts on the same device doesn't leak ritual state.

import { supabase } from "../integrations/supabase/client";

export type IdentityType = "discipline" | "strength" | "focus" | "control";
export type CommitmentDays = 7 | 14 | 30;

const KEY_IDENTITY = "ironclad:identity";
const KEY_COMMIT = "ironclad:commitmentDays";
const KEY_WALK = "ironclad:walkthroughSeen";
const KEY_FIRST_ACTION = "ironclad:firstActionSeen";

let cachedUid: string | null = null;
function uidSuffix(): string {
  if (cachedUid) return `:${cachedUid}`;
  return ":anon";
}

// Resolve current user id once and cache. Safe to call multiple times.
export async function primeUid(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    cachedUid = data.session?.user?.id ?? null;
  } catch {
    cachedUid = null;
  }
}

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(key + uidSuffix());
  } catch {
    return null;
  }
}
function write(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key + uidSuffix(), value);
  } catch {
    // ignore quota errors
  }
}

export function setIdentity(id: IdentityType): void {
  write(KEY_IDENTITY, id);
}
export function getIdentity(): IdentityType | null {
  const v = read(KEY_IDENTITY);
  if (!v) return null;
  if (v === "discipline" || v === "strength" || v === "focus" || v === "control") return v;
  return null;
}

export function setCommitmentDays(days: CommitmentDays): void {
  write(KEY_COMMIT, String(days));
}
export function getCommitmentDays(): CommitmentDays | null {
  const v = read(KEY_COMMIT);
  if (v === "7" || v === "14" || v === "30") return Number(v) as CommitmentDays;
  return null;
}

export function markWalkthroughSeen(): void {
  write(KEY_WALK, "1");
}
export function hasSeenWalkthrough(): boolean {
  return read(KEY_WALK) === "1";
}
export function resetWalkthrough(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(KEY_WALK + uidSuffix());
  } catch {
    // ignore
  }
}

export function markFirstActionSeen(): void {
  write(KEY_FIRST_ACTION, "1");
}
export function hasSeenFirstAction(): boolean {
  return read(KEY_FIRST_ACTION) === "1";
}

export const identityCopy: Record<IdentityType, { label: string; line: string }> = {
  discipline: { label: "Discipline", line: "You are building discipline. Hold the line." },
  strength: { label: "Strength", line: "You are building strength. Move heavy things daily." },
  focus: { label: "Focus", line: "You are building focus. Cut the noise." },
  control: { label: "Control", line: "You are taking control. Own every move." },
};
