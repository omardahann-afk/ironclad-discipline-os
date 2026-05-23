/**
 * Lightweight client-side log of meaningful user/app actions.
 *
 * Surfaces call `recordAction()` when a real state change happens
 * (e.g. "logged set", "ended session", "saved meal", "lock-in secured",
 * "navigated to manual mode"). The chat then reads the most recent action
 * with `getLastAction()` so the AI can:
 *   - acknowledge progress when a step it suggested has now happened
 *   - recover when an action just FAILED ({ success: false } + reason)
 *   - avoid repeating instructions the operator already followed
 *
 * Stored in localStorage with a hard cap of 25 entries and a 24h TTL so
 * stale actions never poison context across days.
 */
const KEY = "ironclad_action_log_v1";
const MAX_ENTRIES = 25;
const TTL_MS = 24 * 60 * 60 * 1000;

export type ActionResult = {
  /** machine-readable verb, e.g. "logged_set", "ended_session", "saved_meal", "navigated_manual_mode" */
  type: string;
  /** human label the AI can quote back, e.g. "Logged 3×8 squats" */
  label?: string;
  /** true if the action completed successfully */
  success: boolean;
  /** optional failure reason ("network error", "validation", etc.) */
  error?: string;
  /** route the action happened on, e.g. "/livecoach" */
  route?: string;
  /** millis since epoch */
  at: number;
  /** small free-form payload — kept short, never PII */
  details?: Record<string, string | number | boolean | null>;
};

type Entry = ActionResult;

function read(): Entry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Entry[];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter((e) => e && typeof e.at === "number" && now - e.at < TTL_MS);
  } catch {
    return [];
  }
}

function write(entries: Entry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(entries.slice(-MAX_ENTRIES)));
  } catch {
    /* quota — ignore */
  }
}

/** Append an action. Cheap — call freely from event handlers. */
export function recordAction(action: Omit<ActionResult, "at"> & { at?: number }): void {
  const entry: Entry = {
    at: action.at ?? Date.now(),
    type: action.type,
    label: action.label,
    success: action.success,
    error: action.error,
    route:
      action.route ??
      (typeof window !== "undefined" ? window.location.pathname : undefined),
    details: action.details,
  };
  const list = read();
  list.push(entry);
  write(list);
}

/** Return up to `limit` most recent actions, newest first. */
export function getRecentActions(limit = 5): ActionResult[] {
  const list = read();
  return list.slice(-limit).reverse();
}

/** Convenience: latest action only, or null. */
export function getLastAction(): ActionResult | null {
  const list = read();
  return list.length > 0 ? list[list.length - 1] : null;
}

/** Clear the log (e.g. on logout). */
export function clearActionLog(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
