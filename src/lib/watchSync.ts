// Watch / Auto-Sync foundation.
//
// The UI is real and persistent (per-user via localStorage namespace).
// Provider integration (Apple Health, Google Fit, Garmin, Strava, etc.)
// can be wired in later — this module exposes a stable surface so the
// UI doesn't have to change when that lands.
//
// We deliberately do NOT fake a successful sync: "Sync Now" only flips
// the lastSyncedAt timestamp once a device is actually marked Connected
// by the user (the manual "Connect Watch" action). Until provider
// integration ships, this is an honest stub that records intent.

import { supabase } from "../integrations/supabase/client";

export type WatchProvider =
  | "apple-health"
  | "google-fit"
  | "garmin"
  | "fitbit"
  | "strava"
  | "other";

export type WatchSyncState = {
  connected: boolean;
  provider: WatchProvider | null;
  deviceLabel: string;
  lastSyncedAt: string | null; // ISO
  connectedAt: string | null; // ISO
};

const KEY_BASE = "ironclad:watchsync:v1";

let cachedUid: string | null = null;
let primed = false;

function suffix(): string {
  return cachedUid ? `:${cachedUid}` : ":anon";
}
function storageKey(): string {
  return KEY_BASE + suffix();
}

const DEFAULT: WatchSyncState = {
  connected: false,
  provider: null,
  deviceLabel: "",
  lastSyncedAt: null,
  connectedAt: null,
};

export async function primeWatchSyncUid(): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    cachedUid = data.session?.user?.id ?? null;
  } catch {
    cachedUid = null;
  }
  primed = true;
}

export function isWatchSyncPrimed(): boolean {
  return primed;
}

function read(): WatchSyncState {
  if (typeof window === "undefined") return { ...DEFAULT };
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return { ...DEFAULT };
    const parsed = JSON.parse(raw) as Partial<WatchSyncState>;
    return {
      connected: !!parsed.connected,
      provider: (parsed.provider as WatchProvider | null) ?? null,
      deviceLabel: typeof parsed.deviceLabel === "string" ? parsed.deviceLabel : "",
      lastSyncedAt: parsed.lastSyncedAt ?? null,
      connectedAt: parsed.connectedAt ?? null,
    };
  } catch {
    return { ...DEFAULT };
  }
}

function write(s: WatchSyncState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(), JSON.stringify(s));
    window.dispatchEvent(new CustomEvent("ironclad:watchsync-changed"));
  } catch {
    // ignore
  }
}

export function getWatchSyncState(): WatchSyncState {
  return read();
}

export function connectWatch(provider: WatchProvider, deviceLabel: string): WatchSyncState {
  const now = new Date().toISOString();
  const s: WatchSyncState = {
    connected: true,
    provider,
    deviceLabel: deviceLabel.slice(0, 60),
    lastSyncedAt: null,
    connectedAt: now,
  };
  write(s);
  return s;
}

export function disconnectWatch(): WatchSyncState {
  write({ ...DEFAULT });
  return { ...DEFAULT };
}

/**
 * Stamp a sync attempt. Returns the new state so callers can update UI.
 * Intentionally does NOT pretend to import workouts — provider hookup
 * will replace this body with a real fetch when it ships.
 */
export function markSyncedNow(): WatchSyncState {
  const cur = read();
  if (!cur.connected) return cur;
  const next = { ...cur, lastSyncedAt: new Date().toISOString() };
  write(next);
  return next;
}

export function formatLastSynced(iso: string | null): string {
  if (!iso) return "Never synced";
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString();
}

export const PROVIDER_LABELS: Record<WatchProvider, string> = {
  "apple-health": "Apple Health",
  "google-fit": "Google Fit",
  garmin: "Garmin",
  fitbit: "Fitbit",
  strava: "Strava",
  other: "Other Device",
};
