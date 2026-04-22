// Short-term training schedule (next ~14 days).
import { supabase } from "../integrations/supabase/client";

export type ScheduleDay = {
  id: string;
  user_id: string;
  scheduled_date: string;
  workout_title: string;
  workout_notes: string;
  completed: boolean;
};

export async function listSchedule(fromISO: string, toISO: string): Promise<ScheduleDay[]> {
  const { data, error } = await supabase
    .from("schedule_days")
    .select("*")
    .gte("scheduled_date", fromISO)
    .lte("scheduled_date", toISO)
    .order("scheduled_date", { ascending: true });
  if (error) throw error;
  return (data ?? []) as ScheduleDay[];
}

export async function upsertScheduleDay(input: {
  scheduled_date: string;
  workout_title: string;
  workout_notes?: string;
  completed?: boolean;
}): Promise<ScheduleDay> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Not signed in");
  const payload = {
    user_id: uid,
    scheduled_date: input.scheduled_date,
    workout_title: input.workout_title.slice(0, 120),
    workout_notes: (input.workout_notes ?? "").slice(0, 1000),
    completed: input.completed ?? false,
  };
  const { data, error } = await supabase
    .from("schedule_days")
    .upsert(payload, { onConflict: "user_id,scheduled_date" })
    .select()
    .single();
  if (error) throw error;
  return data as ScheduleDay;
}

export async function toggleScheduleComplete(id: string, completed: boolean): Promise<void> {
  const { error } = await supabase
    .from("schedule_days")
    .update({ completed })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteScheduleDay(id: string): Promise<void> {
  const { error } = await supabase.from("schedule_days").delete().eq("id", id);
  if (error) throw error;
}

export function next14Days(): string[] {
  const out: string[] = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  for (let i = 0; i < 14; i++) {
    const x = new Date(d);
    x.setDate(d.getDate() + i);
    out.push(x.toISOString().slice(0, 10));
  }
  return out;
}
