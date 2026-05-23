// Simple manual food diary persistence (Lovable Cloud).
import { supabase } from "../integrations/supabase/client";

export type FoodEntry = {
  id: string;
  user_id: string;
  name: string;
  calories: number | null;
  notes: string;
  meal_time: string;
  eaten_on: string; // YYYY-MM-DD
  created_at: string;
};

export async function listFoodEntries(date?: string): Promise<FoodEntry[]> {
  let q = supabase.from("food_entries").select("*").order("created_at", { ascending: false });
  if (date) q = q.eq("eaten_on", date);
  const { data, error } = await q.limit(200);
  if (error) throw error;
  return (data ?? []) as FoodEntry[];
}

export async function addFoodEntry(input: {
  name: string;
  calories?: number | null;
  notes?: string;
  meal_time?: string;
  eaten_on?: string;
}): Promise<FoodEntry> {
  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) throw new Error("Not signed in");
  const payload = {
    user_id: uid,
    name: input.name.slice(0, 200),
    calories: input.calories ?? null,
    notes: (input.notes ?? "").slice(0, 1000),
    meal_time: (input.meal_time ?? "meal").slice(0, 30),
    eaten_on: input.eaten_on ?? new Date().toISOString().slice(0, 10),
  };
  const { data, error } = await supabase.from("food_entries").insert(payload).select().single();
  if (error) throw error;
  return data as FoodEntry;
}

export async function deleteFoodEntry(id: string): Promise<void> {
  const { error } = await supabase.from("food_entries").delete().eq("id", id);
  if (error) throw error;
}
