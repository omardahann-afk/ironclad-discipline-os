/**
 * Escalation tracker — measures how long the same "next move" task has been
 * sitting open and untouched. Drives the AI's tone escalation ladder:
 *
 *   Level 1 (0–15 min)   "Task is open."
 *   Level 2 (15–60 min)  "You're delaying."
 *   Level 3 (60–180 min) "You're choosing not to do it."
 *   Level 4 (180+ min)   "You're breaking your system."
 *
 * State is keyed by goal id so swapping to a different open task resets the
 * clock. Cleared completely when a goal is completed.
 */
const KEY = "ironclad_escalation_v1";
const TTL_MS = 24 * 60 * 60 * 1000;

type Surfaced = { id: string; firstSeenAt: number };

function read(): Surfaced | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Surfaced;
    if (!parsed?.id || typeof parsed.firstSeenAt !== "number") return null;
    if (Date.now() - parsed.firstSeenAt > TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function write(val: Surfaced | null) {
  if (typeof window === "undefined") return;
  try {
    if (val === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(val));
  } catch {
    /* ignore */
  }
}

/**
 * Mark a task as currently surfaced. Resets the clock if the task id
 * changed; otherwise keeps the existing first-seen timestamp.
 */
export function markTaskSurfaced(taskId: string | null): void {
  if (!taskId) {
    write(null);
    return;
  }
  const cur = read();
  if (cur?.id === taskId) return;
  write({ id: taskId, firstSeenAt: Date.now() });
}

/**
 * Get the age in minutes of the currently-surfaced task. Returns 0 when no
 * task is tracked or when the id doesn't match.
 */
export function getTaskAgeMinutes(taskId: string | null): number {
  if (!taskId) return 0;
  const cur = read();
  if (!cur || cur.id !== taskId) return 0;
  return Math.max(0, Math.floor((Date.now() - cur.firstSeenAt) / 60_000));
}

/** Map age to escalation level 1–4. */
export function escalationLevel(ageMinutes: number): 1 | 2 | 3 | 4 {
  if (ageMinutes >= 180) return 4;
  if (ageMinutes >= 60) return 3;
  if (ageMinutes >= 15) return 2;
  return 1;
}

export const escalationCopy: Record<1 | 2 | 3 | 4, string> = {
  1: "Task is open.",
  2: "You're delaying.",
  3: "You're choosing not to do it.",
  4: "You're breaking your system.",
};

/** Clear the tracker — call when a task is completed or all goals close. */
export function clearEscalation(): void {
  write(null);
}
