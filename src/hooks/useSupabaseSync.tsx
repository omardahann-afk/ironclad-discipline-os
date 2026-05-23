import { useEffect, useRef } from "react";
import { supabase } from "../integrations/supabase/client";
import { useApp, todayStr, type AppState, type Goal, type ChatMessage, type AiTone } from "../lib/store";
import type { Meal } from "../lib/nutrition";

/**
 * Bridges Supabase data into the AppCtx (which the rest of the app already reads
 * via useApp). Runs at the root, inside AppCtx.Provider.
 *
 * - Watches auth state. On session, hydrates state from DB.
 * - Persists meaningful changes back to DB (profile + goals).
 * - On sign out, resets to a clean unauthenticated state.
 */
export function useSupabaseSync() {
  const { state, setState } = useApp();
  const userIdRef = useRef<string | null>(null);
  const hydratedRef = useRef(false);
  const lastPersistRef = useRef<string>("");

  // ---- Auth listener: hydrate / clear on session changes ----
  useEffect(() => {
    let alive = true;

    const hydrate = async (userId: string) => {
      hydratedRef.current = false;

      const today = todayStr();
      const [profileRes, goalsRes, historyRes, messagesRes, mealsRes] = await Promise.all([
        supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("user_goals").select("*").eq("user_id", userId).order("position"),
        supabase
          .from("daily_checkins")
          .select("date, score")
          .eq("user_id", userId)
          .order("date", { ascending: false })
          .limit(7),
        supabase
          .from("ai_messages")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: true })
          .limit(100),
        supabase
          .from("meals" as any)
          .select("*")
          .eq("user_id", userId)
          .eq("date", today)
          .order("created_at", { ascending: false }),
      ]);

      if (!alive) return;

      const profile = profileRes.data;
      const goalsRows = goalsRes.data ?? [];
      const checkins = (historyRes.data ?? []).slice().reverse(); // oldest -> newest
      const messageRows = messagesRes.data ?? [];

      // Build goals; mark completed if completed_on === today
      const goals: Goal[] = goalsRows.map((g: any) => ({
        id: g.slug,
        title: g.title,
        target: g.target,
        weight: g.weight,
        critical: g.critical,
        icon: g.icon,
        completed: g.completed_on === today,
      }));

      // Build 7-day chart: pad to 7 entries with day labels
      const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const last7: { day: string; score: number }[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const iso = d.toISOString().slice(0, 10);
        const isToday = i === 0;
        const label = isToday ? "Today" : days[d.getDay()];
        const found = checkins.find((c) => c.date === iso);
        last7.push({ day: label, score: found?.score ?? 0 });
      }

      // Filter out stale transient error messages from prior sessions so they
      // don't haunt the chat history after a network blip.
      const STALE_ERROR_PATTERNS = [
        /comms failed/i,
        /signal dropped/i,
        /brief signal drop/i,
      ];
      const messages: ChatMessage[] = messageRows
        .filter((m: any) =>
          m.role !== "ai" || !STALE_ERROR_PATTERNS.some((rx) => rx.test(m.content))
        )
        .map((m: any) => ({
          id: m.id,
          role: m.role as "user" | "ai",
          content: m.content,
          timestamp: new Date(m.created_at).getTime(),
        }));

      const mealRows = (mealsRes.data ?? []) as any[];
      const meals: Meal[] = mealRows.map((m) => ({
        id: m.id,
        name: m.name,
        calories: m.calories,
        protein_g: m.protein_g,
        carbs_g: m.carbs_g,
        fats_g: m.fats_g,
        items: Array.isArray(m.items) ? m.items : [],
        notes: m.notes ?? "",
        date: m.date,
        created_at: new Date(m.created_at).getTime(),
      }));

      const next: AppState = {
        onboarded: !!profile?.onboarded,
        name: profile?.name ?? "",
        mission: profile?.mission ?? "",
        tone: (profile?.tone as AiTone) ?? "commander",
        threshold: profile?.threshold ?? 75,
        goals,
        currentStreak: profile?.current_streak ?? 0,
        bestStreak: profile?.best_streak ?? 0,
        scoreHistory: last7,
        messages: messages.length
          ? messages
          : [
              {
                id: crypto.randomUUID(),
                role: "ai",
                content:
                  "You opened the app. Good. That's the easy part. Now lock in the day. What's the first move?",
                timestamp: Date.now(),
              },
            ],
        lastLockInDate: profile?.last_lockin_date ?? null,
        startDate: profile?.start_date ?? today,
        training: {
          goal: (profile as any)?.training_goal ?? "",
          experience: (profile as any)?.experience ?? "",
          sessionMinutes: (profile as any)?.session_minutes ?? 45,
          location: (profile as any)?.training_location ?? "",
        },
        meals,
      };

      setState(next);
      // Snapshot what we just hydrated so we don't immediately push it back
      lastPersistRef.current = serializeForPersist(next);
      hydratedRef.current = true;
    };

    const clear = () => {
      hydratedRef.current = false;
      lastPersistRef.current = "";
      setState({
        onboarded: false,
        name: "",
        mission: "",
        tone: "commander",
        threshold: 75,
        goals: [],
        currentStreak: 0,
        bestStreak: 0,
        scoreHistory: [],
        messages: [],
        lastLockInDate: null,
        startDate: todayStr(),
        training: { goal: "", experience: "", sessionMinutes: 45, location: "" },
        meals: [],
      });
    };

    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id ?? null;
      userIdRef.current = uid;
      if (uid) hydrate(uid);
      else clear();
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_evt, session) => {
      const uid = session?.user?.id ?? null;
      const prev = userIdRef.current;
      userIdRef.current = uid;
      if (uid && uid !== prev) hydrate(uid);
      if (!uid && prev) clear();
    });

    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Debounced persistence: profile + goal completions ----
  useEffect(() => {
    if (!hydratedRef.current || !userIdRef.current) return;

    const snapshot = serializeForPersist(state);
    if (snapshot === lastPersistRef.current) return;

    const uid = userIdRef.current;
    const handle = setTimeout(async () => {
      lastPersistRef.current = snapshot;

      // Persist profile fields
      await supabase
        .from("profiles")
        .update({
          name: state.name,
          mission: state.mission,
          tone: state.tone,
          threshold: state.threshold,
          onboarded: state.onboarded,
          current_streak: state.currentStreak,
          best_streak: state.bestStreak,
          last_lockin_date: state.lastLockInDate,
          start_date: state.startDate,
          training_goal: state.training.goal,
          experience: state.training.experience,
          session_minutes: state.training.sessionMinutes,
          training_location: state.training.location,
        } as any)
        .eq("user_id", uid);

      // Sync goals: upsert all current goals, delete any DB rows no longer present.
      const today = todayStr();
      const { data: existingGoals } = await supabase
        .from("user_goals")
        .select("slug")
        .eq("user_id", uid);
      const existingSlugs = new Set((existingGoals ?? []).map((r: any) => r.slug as string));
      const currentSlugs = new Set(state.goals.map((g) => g.id));
      const toDelete = [...existingSlugs].filter((s) => !currentSlugs.has(s));

      await Promise.all([
        ...state.goals.map((g, idx) =>
          supabase.from("user_goals").upsert(
            {
              user_id: uid,
              slug: g.id,
              title: g.title,
              target: g.target,
              icon: g.icon,
              weight: g.weight,
              critical: g.critical,
              position: idx,
              completed_on: g.completed ? today : null,
            },
            { onConflict: "user_id,slug" }
          )
        ),
        toDelete.length > 0
          ? supabase.from("user_goals").delete().eq("user_id", uid).in("slug", toDelete)
          : Promise.resolve(),
      ]);
    }, 400);

    return () => clearTimeout(handle);
  }, [state]);
}

// Stringify only the fields we persist so we avoid loops on volatile fields
function serializeForPersist(s: AppState): string {
  return JSON.stringify({
    name: s.name,
    mission: s.mission,
    tone: s.tone,
    threshold: s.threshold,
    onboarded: s.onboarded,
    currentStreak: s.currentStreak,
    bestStreak: s.bestStreak,
    lastLockInDate: s.lastLockInDate,
    startDate: s.startDate,
    training: s.training,
    goals: s.goals.map((g) => ({
      id: g.id,
      title: g.title,
      target: g.target,
      icon: g.icon,
      weight: g.weight,
      critical: g.critical,
      completed: g.completed,
    })),
  });
}
