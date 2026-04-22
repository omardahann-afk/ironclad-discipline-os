// Synced activities — workouts imported from a connected wearable.
//
// This is the data plane behind the Watch Sync system. UI surfaces
// (Progress weekly summary, calendar, streak, recent activity) read
// from here so synced workouts feel like first-class app data.

import { supabase } from "../integrations/supabase/client";
import type { WatchProvider } from "./watchSync";

export type SyncedActivity = {
  id: string;
  user_id: string;
  provider: WatchProvider | string;
  external_activity_id: string;
  activity_type: string;
  started_at: string; // ISO
  completed_at: string | null;
  duration_minutes: number;
  calories: number | null;
  distance_km: number | null;
  source: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

export type NewSyncedActivity = {
  provider: WatchProvider | string;
  external_activity_id?: string;
  activity_type?: string;
  started_at: string; // ISO datetime
  duration_minutes: number;
  calories?: number | null;
  distance_km?: number | null;
  notes?: string;
};

const REFRESH_EVENT = "ironclad:synced-activities-changed";

export function notifySyncedActivitiesChanged(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(REFRESH_EVENT));
  } catch {
    // ignore
  }
}

export function onSyncedActivitiesChanged(handler: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(REFRESH_EVENT, handler);
  return () => window.removeEventListener(REFRESH_EVENT, handler);
}

/** List synced activities whose started_at falls inside [fromISO, toISO] (date-only inclusive). */
export async function listSyncedActivitiesInRange(
  fromISODate: string,
  toISODate: string,
): Promise<SyncedActivity[]> {
  const fromTs = `${fromISODate}T00:00:00.000Z`;
  // Bump end to next-day 00:00 to be inclusive of the toISO date.
  const end = new Date(`${toISODate}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + 1);
  const toTs = end.toISOString();

  const { data, error } = await supabase
    .from("synced_activities")
    .select("*")
    .gte("started_at", fromTs)
    .lt("started_at", toTs)
    .order("started_at", { ascending: false })
    .limit(500);
  if (error) return [];
  return (data ?? []) as SyncedActivity[];
}

/** Insert a synced activity for the current user. Returns the created row or null on failure. */
export async function addSyncedActivity(
  input: NewSyncedActivity,
): Promise<SyncedActivity | null> {
  const { data: session } = await supabase.auth.getSession();
  const uid = session.session?.user?.id;
  if (!uid) return null;

  const payload = {
    user_id: uid,
    provider: input.provider,
    external_activity_id: input.external_activity_id ?? "",
    activity_type: (input.activity_type ?? "workout").slice(0, 60),
    started_at: input.started_at,
    duration_minutes: Math.max(0, Math.round(input.duration_minutes || 0)),
    calories: input.calories ?? null,
    distance_km: input.distance_km ?? null,
    source: "wearable",
    notes: (input.notes ?? "").slice(0, 500),
  };

  const { data, error } = await supabase
    .from("synced_activities")
    .insert(payload)
    .select("*")
    .single();
  if (error || !data) return null;
  notifySyncedActivitiesChanged();
  return data as SyncedActivity;
}

/** Convert an ISO datetime to a YYYY-MM-DD date string in local time. */
export function isoToLocalDate(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
