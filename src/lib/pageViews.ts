/**
 * Lightweight visitor tracking for the conversion-rate metric.
 *
 * - One row per page view on `/` and `/auth` (anonymous landing surfaces).
 * - A stable per-browser `session_token` (random hex, 30-day lifetime in
 *   localStorage) lets us count distinct visitors without any PII.
 * - Inserts use the public `page_views` insert policy which validates shape
 *   only — no auth required.
 */
import { supabase } from "../integrations/supabase/client";

const STORAGE_KEY = "ironclad_visitor_id";
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const DEDUPE_KEY = "ironclad_pv_recent"; // path -> last-logged ms

interface StoredToken {
  token: string;
  createdAt: number;
}

function generateToken(): string {
  // 16 random bytes -> 32-char hex. Matches the policy regex `^[a-zA-Z0-9_-]+$`.
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function getOrCreateSessionToken(): string {
  if (typeof window === "undefined") return generateToken();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredToken;
      if (parsed?.token && Date.now() - parsed.createdAt < TOKEN_TTL_MS) {
        return parsed.token;
      }
    }
  } catch {
    /* ignore parse errors */
  }
  const token = generateToken();
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ token, createdAt: Date.now() } satisfies StoredToken)
    );
  } catch {
    /* ignore quota errors */
  }
  return token;
}

/** Avoid logging the same path more than once per 5 minutes per browser. */
function shouldLog(path: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(DEDUPE_KEY);
    const map: Record<string, number> = raw ? JSON.parse(raw) : {};
    const last = map[path] ?? 0;
    if (Date.now() - last < 5 * 60 * 1000) return false;
    map[path] = Date.now();
    window.localStorage.setItem(DEDUPE_KEY, JSON.stringify(map));
    return true;
  } catch {
    return true;
  }
}

export async function logPageView(path: string): Promise<void> {
  if (typeof window === "undefined") return;
  if (!shouldLog(path)) return;

  const session_token = getOrCreateSessionToken();
  const user_agent = (navigator.userAgent || "").slice(0, 500);

  // Fire-and-forget; we never block the UI on this.
  await supabase
    .from("page_views")
    .insert({ path, session_token, user_agent })
    .then(() => undefined, () => undefined);
}
