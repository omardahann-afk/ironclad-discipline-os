// Strava-inspired progress dashboard:
//  • Weekly summary (workouts / streak / time)
//  • 14-day activity bar chart
//  • Active-days calendar grid (last 28 days)
//  • Recent activity log
//  • Strength progression sparklines per exercise
//
// Pulls from existing Supabase tables only (schedule_days completed,
// food_entries, exercise_weights). No new tables — additional features
// (Strava OAuth, real wearable sync) ship in Pass B.

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Activity,
  Flame,
  Dumbbell,
  Calendar as CalIcon,
  Target,
  Watch,
} from "lucide-react";
import { supabase } from "../integrations/supabase/client";
import { listWeights, type WeightLog } from "../lib/weights";
import { listSchedule, type ScheduleDay } from "../lib/schedule";
import { useMiniTour } from "../hooks/useTutorial";
import { MiniTour } from "../components/tutorial/MiniTour";
import { WatchSyncCard } from "../components/WatchSyncCard";
import {
  isoToLocalDate,
  listSyncedActivitiesInRange,
  onSyncedActivitiesChanged,
  type SyncedActivity,
} from "../lib/syncedActivities";

export const Route = createFileRoute("/progress")({
  head: () => ({
    meta: [
      { title: "Progress — IRONCLAD" },
      { name: "description", content: "Your consistency, measured." },
    ],
  }),
  component: ProgressPage,
});

type DayPoint = {
  iso: string;
  label: string;
  workouts: number;
  meals: number;
};
type ActivityRow = {
  iso: string;
  kind: "workout" | "weights" | "meal" | "synced";
  title: string;
  subtitle: string;
  autoSynced?: boolean;
};

function isoDaysAgo(n: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

function ProgressPage() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [days14, setDays14] = useState<DayPoint[]>([]);
  const [days28, setDays28] = useState<DayPoint[]>([]);
  const [weightSeries, setWeightSeries] = useState<
    { ex: string; data: { d: string; w: number }[] }[]
  >([]);
  const [recent, setRecent] = useState<ActivityRow[]>([]);
  const [totals, setTotals] = useState({
    workoutsWeek: 0,
    workouts14: 0,
    setsWeek: 0,
    streak: 0,
    weeklyTarget: 4,
    syncedWeek: 0,
    syncedMinutesWeek: 0,
  });
  const tour = useMiniTour("progress", { enabled: !loading });

  useEffect(() => {
    let cancelled = false;
    let reloadTimer: ReturnType<typeof setTimeout> | null = null;

    const load = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        nav({ to: "/auth" });
        return;
      }
      try {
        const isoToday = isoDaysAgo(0);
        const isoStart28 = isoDaysAgo(27);
        const isoStart7 = isoDaysAgo(6);

        const [sched, weights, foods, synced] = await Promise.all([
          listSchedule(isoStart28, isoToday),
          listWeights(200),
          listFoodEntriesRange(isoStart28, isoToday),
          listSyncedActivitiesInRange(isoStart28, isoToday),
        ]);
        if (cancelled) return;

        // Build day buckets.
        const points28 = buildDayBuckets(isoStart28, 28);
        const idxByIso28 = new Map(points28.map((p, i) => [p.iso, i]));

        // Track which (iso) days a manual scheduled workout already exists,
        // so a synced workout on the same day doesn't double-count.
        const manualWorkoutDays = new Set<string>();
        for (const s of sched) {
          if (s.completed) {
            const i = idxByIso28.get(s.scheduled_date);
            if (i !== undefined) {
              points28[i].workouts += 1;
              manualWorkoutDays.add(s.scheduled_date);
            }
          }
        }
        for (const f of foods) {
          const i = idxByIso28.get(f.eaten_on);
          if (i !== undefined) points28[i].meals += 1;
        }
        // Weight sets count as workout activity too.
        for (const w of weights) {
          const i = idxByIso28.get(w.performed_on);
          if (i !== undefined) points28[i].workouts += 0; // counted via sets metric, not workout count
        }
        // Fold synced activities — dedupe against same-day manual workouts.
        const syncedDayCounted = new Set<string>();
        for (const a of synced) {
          const dateISO = isoToLocalDate(a.started_at);
          const i = idxByIso28.get(dateISO);
          if (i === undefined) continue;
          if (manualWorkoutDays.has(dateISO)) continue;
          if (syncedDayCounted.has(dateISO)) continue;
          points28[i].workouts += 1;
          syncedDayCounted.add(dateISO);
        }

        setDays28(points28);
        setDays14(points28.slice(-14));

        // Weekly + streak.
        const last7 = points28.slice(-7);
        const workoutsWeek = last7.reduce((s, d) => s + d.workouts, 0);
        const workouts14 = points28.slice(-14).reduce((s, d) => s + d.workouts, 0);
        const setsWeek = countWithin(weights, isoStart7, isoToday);
        const streak = computeStreak(points28);

        // Synced totals for the visible week.
        let syncedWeek = 0;
        let syncedMinutesWeek = 0;
        for (const a of synced) {
          const dateISO = isoToLocalDate(a.started_at);
          if (dateISO >= isoStart7 && dateISO <= isoToday) {
            syncedWeek += 1;
            syncedMinutesWeek += a.duration_minutes || 0;
          }
        }

        setTotals({
          workoutsWeek,
          workouts14,
          setsWeek,
          streak,
          weeklyTarget: 4,
          syncedWeek,
          syncedMinutesWeek,
        });

        // Recent activity log (top 10 across sources).
        setRecent(buildActivityLog(sched, weights, foods, synced).slice(0, 10));

        // Strength progression — top 3 exercises by recency.
        const series = buildWeightSeries(weights);
        setWeightSeries(series);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();

    // Refetch when synced activities change (e.g. user imports a workout).
    const off = onSyncedActivitiesChanged(() => {
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        if (!cancelled) load();
      }, 150);
    });

    return () => {
      cancelled = true;
      if (reloadTimer) clearTimeout(reloadTimer);
      off();
    };
  }, [nav]);

  const weeklyPct = Math.min(
    100,
    Math.round((totals.workoutsWeek / totals.weeklyTarget) * 100),
  );

  return (
    <div className="px-5 pt-8 pb-24">
      <div className="flex items-center justify-between">
        <Link
          to="/home"
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          <ArrowLeft size={16} />
        </Link>
        <div className="text-stencil text-[10px] tracking-[0.25em] text-muted-foreground">
          LAST 28 DAYS
        </div>
      </div>

      <div className="mt-6">
        <div
          className="text-stencil text-[10px] tracking-[0.25em]"
          style={{ color: "var(--color-ember)" }}
        >
          PROGRESS
        </div>
        <h1 className="text-display text-3xl mt-1.5 leading-tight">Your Trend</h1>
        <p className="text-mono text-[12px] text-muted-foreground mt-2">
          Consistency, work, and load — at a glance.
        </p>
      </div>

      {/* === Weekly Summary === */}
      <div className="mt-5 grid grid-cols-3 gap-2" data-tutorial="progress-weekly">
        <Stat icon={Activity} label="WORKOUTS" value={totals.workoutsWeek} sub="this wk" />
        <Stat icon={Flame} label="STREAK" value={totals.streak} sub="days" accent />
        <Stat icon={Dumbbell} label="SETS" value={totals.setsWeek} sub="this wk" />
      </div>

      {totals.syncedWeek > 0 && (
        <div
          className="mt-2 rounded-xl px-3 py-2 flex items-center gap-2"
          style={{
            background: "oklch(0.18 0.04 50 / 0.35)",
            border: "1px solid oklch(0.32 0.04 50 / 0.6)",
          }}
        >
          <Watch size={12} style={{ color: "var(--color-ember)" }} />
          <span className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
            AUTO SYNCED · {totals.syncedWeek} WORKOUT{totals.syncedWeek === 1 ? "" : "S"}
            {totals.syncedMinutesWeek > 0 ? ` · ${totals.syncedMinutesWeek} MIN` : ""}
          </span>
        </div>
      )}

      {/* === Weekly Goal === */}
      <div
        className="mt-3 rounded-2xl p-4"
        style={{
          background: "linear-gradient(135deg, oklch(0.20 0.04 50 / 0.55), oklch(0.14 0.008 270 / 0.85))",
          border: "1px solid oklch(0.32 0.04 50 / 0.7)",
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Target size={14} style={{ color: "var(--color-ember)" }} />
            <span
              className="text-stencil text-[10px] tracking-[0.2em]"
              style={{ color: "var(--color-ember)" }}
            >
              WEEKLY GOAL
            </span>
          </div>
          <div className="text-stencil text-[10px] text-muted-foreground tracking-[0.2em]">
            {totals.workoutsWeek}/{totals.weeklyTarget}
          </div>
        </div>
        <div
          className="mt-3 h-2 w-full rounded-full overflow-hidden"
          style={{ background: "oklch(0.20 0.008 270)" }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${weeklyPct}%`,
              background:
                "linear-gradient(90deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            }}
          />
        </div>
        <div className="mt-2 text-mono text-[11px] text-muted-foreground">
          {weeklyPct >= 100
            ? "Week locked. Push the next one."
            : `${totals.weeklyTarget - totals.workoutsWeek} more to hit your week.`}
        </div>
      </div>

      {loading ? (
        <div className="mt-6 text-mono text-xs text-muted-foreground">Loading…</div>
      ) : (
        <>
          {/* === 14-day bar chart === */}
          <div className="mt-5 card-iron p-4" data-tutorial="progress-trend">
            <div className="flex items-center justify-between">
              <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
                ACTIVITY · 14 DAYS
              </div>
              <div className="text-stencil text-[10px] text-muted-foreground tracking-[0.2em]">
                {totals.workouts14} TOTAL
              </div>
            </div>
            <ActivityBars days={days14} />
          </div>

          {/* === 28-day calendar grid === */}
          <div className="mt-4 card-iron p-4" data-tutorial="progress-calendar">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalIcon size={12} style={{ color: "var(--color-ember)" }} />
                <span className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
                  ACTIVE DAYS
                </span>
              </div>
              <div className="text-stencil text-[10px] text-muted-foreground tracking-[0.2em]">
                {days28.filter((d) => d.workouts > 0).length}/28
              </div>
            </div>
            <CalendarGrid days={days28} />
            <div className="mt-3 flex items-center gap-3 text-stencil text-[9px] tracking-[0.18em] text-muted-foreground">
              <LegendDot tone="empty" /> REST
              <LegendDot tone="lit" /> TRAINED
              <LegendDot tone="hot" /> 2+
            </div>
          </div>

          {/* === Recent activity log === */}
          <div className="mt-4">
            <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-2">
              RECENT ACTIVITY
            </div>
            {recent.length === 0 ? (
              <div className="card-iron p-4 text-mono text-xs text-muted-foreground">
                No activity yet. Your logs land here.
              </div>
            ) : (
              <div className="space-y-2">
                {recent.map((r, i) => (
                  <ActivityItem key={`${r.iso}-${i}`} row={r} />
                ))}
              </div>
            )}
          </div>

          {/* === Strength progression === */}
          <div className="mt-4">
            <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-2">
              STRENGTH PROGRESSION
            </div>
            {weightSeries.length === 0 ? (
              <div className="card-iron p-4 text-mono text-xs text-muted-foreground">
                Log at least 2 sets of the same exercise to see progression.
              </div>
            ) : (
              <div className="space-y-3">
                {weightSeries.map((s) => (
                  <div key={s.ex} className="card-iron p-4">
                    <div className="flex items-center justify-between">
                      <div className="text-display text-sm">{s.ex}</div>
                      <div className="text-stencil text-[10px] text-muted-foreground tracking-[0.2em]">
                        {s.data[s.data.length - 1].w}kg
                      </div>
                    </div>
                    <Sparkline points={s.data.map((d) => d.w)} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* === Auto Sync (secondary entry; primary lives in Profile) === */}
          <div className="mt-4">
            <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-2">
              DEVICES
            </div>
            <WatchSyncCard />
          </div>
        </>
      )}

      {tour.show && <MiniTour tourKey="progress" onFinish={tour.dismiss} />}
    </div>
  );
}

// ============= Helpers =============

function buildDayBuckets(startISO: string, n: number): DayPoint[] {
  const start = new Date(startISO);
  const points: DayPoint[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    points.push({
      iso: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString(undefined, { weekday: "narrow" }),
      workouts: 0,
      meals: 0,
    });
  }
  return points;
}

function computeStreak(points: DayPoint[]): number {
  // Consecutive days ending today with workouts > 0.
  let streak = 0;
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i].workouts > 0) streak += 1;
    else break;
  }
  return streak;
}

function countWithin(weights: WeightLog[], fromISO: string, toISO: string): number {
  return weights.filter((w) => w.performed_on >= fromISO && w.performed_on <= toISO).length;
}

function buildWeightSeries(weights: WeightLog[]) {
  const byEx = new Map<string, { d: string; w: number }[]>();
  for (const w of weights) {
    if (!byEx.has(w.exercise)) byEx.set(w.exercise, []);
    byEx.get(w.exercise)!.push({ d: w.performed_on, w: w.weight_kg });
  }
  return Array.from(byEx.entries())
    .map(([ex, rows]) => ({
      ex,
      data: rows.sort((a, b) => +new Date(a.d) - +new Date(b.d)).slice(-12),
    }))
    .filter((s) => s.data.length >= 2)
    .sort((a, b) => +new Date(b.data[b.data.length - 1].d) - +new Date(a.data[a.data.length - 1].d))
    .slice(0, 3);
}

function buildActivityLog(
  sched: ScheduleDay[],
  weights: WeightLog[],
  foods: { eaten_on: string; name?: string }[],
  synced: SyncedActivity[],
): ActivityRow[] {
  const rows: ActivityRow[] = [];
  for (const s of sched.filter((x) => x.completed)) {
    rows.push({
      iso: s.scheduled_date,
      kind: "workout",
      title: s.workout_title || "Workout",
      subtitle: "Scheduled · completed",
    });
  }
  for (const w of weights) {
    rows.push({
      iso: w.performed_on,
      kind: "weights",
      title: w.exercise,
      subtitle: `${w.weight_kg}kg${w.reps ? ` × ${w.reps}` : ""}${w.sets ? ` × ${w.sets} sets` : ""}`,
    });
  }
  for (const f of foods) {
    rows.push({
      iso: f.eaten_on,
      kind: "meal",
      title: f.name?.trim() ? f.name : "Meal logged",
      subtitle: "Food diary",
    });
  }
  for (const a of synced) {
    const dur = a.duration_minutes ? `${a.duration_minutes} min` : "";
    const cal = a.calories ? ` · ${a.calories} kcal` : "";
    const dist = a.distance_km ? ` · ${a.distance_km} km` : "";
    const provider = (a.provider || "wearable").toString().replace("-", " ");
    rows.push({
      iso: isoToLocalDate(a.started_at),
      kind: "synced",
      title: capitalize(a.activity_type || "Workout"),
      subtitle: `${dur}${cal}${dist} · ${provider}`.trim(),
      autoSynced: true,
    });
  }
  return rows.sort((a, b) => (a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : 0));
}

function capitalize(s: string): string {
  return s.length ? s[0].toUpperCase() + s.slice(1) : s;
}

// ============= Subcomponents =============

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  value: number;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div
      className="card-iron p-3"
      style={
        accent
          ? {
              background: "oklch(0.18 0.04 50 / 0.45)",
              borderColor: "oklch(0.40 0.06 50)",
            }
          : undefined
      }
    >
      <div
        className="flex items-center gap-1.5"
        style={{ color: "var(--color-ember)" }}
      >
        <Icon size={12} />
      </div>
      <div className="text-display text-xl mt-1 tabular-nums">{value}</div>
      <div className="text-stencil text-[9px] tracking-[0.2em] text-muted-foreground mt-0.5">
        {label}
        {sub ? ` · ${sub}` : ""}
      </div>
    </div>
  );
}

function ActivityBars({ days }: { days: DayPoint[] }) {
  const max = Math.max(1, ...days.map((d) => d.workouts + d.meals));
  return (
    <div className="mt-3 flex items-end justify-between gap-1 h-24">
      {days.map((d) => {
        const total = d.workouts + d.meals;
        const h = Math.max(2, (total / max) * 100);
        return (
          <div key={d.iso} className="flex-1 flex flex-col items-center gap-1">
            <div
              className="w-full rounded-md transition-all"
              style={{
                height: `${h}%`,
                background:
                  total === 0
                    ? "oklch(0.20 0.008 270)"
                    : "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.55 0.22 40))",
              }}
            />
            <div className="text-stencil text-[8px] text-muted-foreground">{d.label}</div>
          </div>
        );
      })}
    </div>
  );
}

function CalendarGrid({ days }: { days: DayPoint[] }) {
  // 4 rows × 7 columns. Strava-style filled cells.
  return (
    <div className="mt-3 grid grid-cols-7 gap-1.5">
      {days.map((d) => {
        const tone =
          d.workouts >= 2 ? "hot" : d.workouts === 1 ? "lit" : "empty";
        const bg =
          tone === "hot"
            ? "linear-gradient(135deg, oklch(0.78 0.20 55), oklch(0.55 0.24 35))"
            : tone === "lit"
              ? "oklch(0.55 0.18 50 / 0.7)"
              : "oklch(0.20 0.008 270)";
        return (
          <div
            key={d.iso}
            title={`${d.iso} · ${d.workouts} workout(s)`}
            className="aspect-square rounded-md"
            style={{
              background: bg,
              border:
                tone === "empty"
                  ? "1px solid oklch(0.24 0.008 270)"
                  : "1px solid oklch(0.55 0.18 50 / 0.4)",
            }}
          />
        );
      })}
    </div>
  );
}

function LegendDot({ tone }: { tone: "empty" | "lit" | "hot" }) {
  const bg =
    tone === "hot"
      ? "linear-gradient(135deg, oklch(0.78 0.20 55), oklch(0.55 0.24 35))"
      : tone === "lit"
        ? "oklch(0.55 0.18 50 / 0.7)"
        : "oklch(0.20 0.008 270)";
  return (
    <span
      className="inline-block w-2.5 h-2.5 rounded-sm mr-1"
      style={{
        background: bg,
        border: tone === "empty" ? "1px solid oklch(0.24 0.008 270)" : "none",
      }}
    />
  );
}

function ActivityItem({ row }: { row: ActivityRow }) {
  const Icon =
    row.kind === "workout"
      ? Activity
      : row.kind === "weights"
        ? Dumbbell
        : row.kind === "synced"
          ? Watch
          : Flame;
  return (
    <div className="card-iron p-3 flex items-center gap-3">
      <div
        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: "oklch(0.18 0.04 50)", color: "var(--color-ember)" }}
      >
        <Icon size={14} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="text-display text-sm truncate">{row.title}</div>
          {row.autoSynced && (
            <span
              className="text-stencil text-[8px] tracking-[0.2em] px-1.5 py-0.5 rounded shrink-0"
              style={{
                color: "var(--color-ember)",
                background: "oklch(0.18 0.04 50 / 0.6)",
                border: "1px solid oklch(0.40 0.06 50 / 0.6)",
              }}
            >
              AUTO SYNCED
            </span>
          )}
        </div>
        <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mt-0.5 truncate">
          {row.subtitle}
        </div>
      </div>
      <div className="text-stencil text-[10px] text-muted-foreground tracking-[0.2em] shrink-0">
        {row.iso}
      </div>
    </div>
  );
}

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = max - min || 1;
  const w = 280;
  const h = 60;
  const step = w / (points.length - 1);
  const path = points
    .map((p, i) => {
      const x = i * step;
      const y = h - ((p - min) / range) * h;
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-2 w-full h-16" preserveAspectRatio="none">
      <path
        d={path}
        fill="none"
        stroke="oklch(0.72 0.20 55)"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {points.map((p, i) => {
        const x = i * step;
        const y = h - ((p - min) / range) * h;
        return <circle key={i} cx={x} cy={y} r="2.5" fill="oklch(0.78 0.18 55)" />;
      })}
    </svg>
  );
}

// Range query helper for foods (kept local to avoid leaking into foodDiary lib).
async function listFoodEntriesRange(
  fromISO: string,
  toISO: string,
): Promise<{ eaten_on: string; name: string }[]> {
  const { data, error } = await supabase
    .from("food_entries")
    .select("eaten_on, name")
    .gte("eaten_on", fromISO)
    .lte("eaten_on", toISO)
    .limit(500);
  if (error) return [];
  return (data ?? []) as { eaten_on: string; name: string }[];
}
