// Strength progression tracking.
import { supabase } from "../integrations/supabase/client";

export type WeightLog = {
  id: string;
  user_id: string;
  exercise: string;
  weight_kg: number;
  reps: number;
  sets: number;
  notes: string;
  performed_on: string;
  created_at: string;
};

export async function listWeights(limit = 100): Promise<WeightLog[]> {
  const { data, error } = await supabase
    .from("exercise_weights")
    .select("*")
    .order("performed_on", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as WeightLog[];
}

export async function listWeightsForExercise(exercise: string): Promise<WeightLog[]> {
  const { data, error } = await supabase
    .from("exercise_weights")
    .select("*")
    .eq("exercise", exercise)
    .order("performed_on", { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as WeightLog[];
}

export async function addWeight(input: {
  exercise: string;
  weight_kg: number;
  reps?: number;
  sets?: number;
  notes?: string;
  performed_on?: string;
}): Promise<WeightLog> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Not signed in");
  const payload = {
    user_id: uid,
    exercise: input.exercise.slice(0, 100),
    weight_kg: Number(input.weight_kg) || 0,
    reps: Math.max(0, Math.floor(input.reps ?? 0)),
    sets: Math.max(0, Math.floor(input.sets ?? 0)),
    notes: (input.notes ?? "").slice(0, 500),
    performed_on: input.performed_on ?? new Date().toISOString().slice(0, 10),
  };
  const { data, error } = await supabase
    .from("exercise_weights")
    .insert(payload)
    .select()
    .single();
  if (error) throw error;
  return data as WeightLog;
}

export async function deleteWeight(id: string): Promise<void> {
  const { error } = await supabase.from("exercise_weights").delete().eq("id", id);
  if (error) throw error;
}
