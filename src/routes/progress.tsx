import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Activity, Flame, Dumbbell } from "lucide-react";
import { supabase } from "../integrations/supabase/client";
import { listWeights } from "../lib/weights";
import { listSchedule, next14Days } from "../lib/schedule";
import { listFoodEntries } from "../lib/foodDiary";

export const Route = createFileRoute("/progress")({
  head: () => ({
    meta: [
      { title: "Progress — IRONCLAD" },
      { name: "description", content: "Your consistency, measured." },
    ],
  }),
  component: ProgressPage,
});

type DayPoint = { iso: string; label: string; workouts: number; meals: number };

function ProgressPage() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState<DayPoint[]>([]);
  const [weightSeries, setWeightSeries] = useState<{ ex: string; data: { d: string; w: number }[] }[]>([]);
  const [totals, setTotals] = useState({ workouts: 0, meals: 0, sets: 0 });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        nav({ to: "/auth" });
        return;
      }
      try {
        // Last 14 days range.
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const isoToday = today.toISOString().slice(0, 10);
        const start = new Date(today);
        start.setDate(today.getDate() - 13);
        const isoStart = start.toISOString().slice(0, 10);

        const [sched, weights, foods] = await Promise.all([
          listSchedule(isoStart, isoToday),
          listWeights(200),
          listFoodEntriesRange(isoStart, isoToday),
        ]);
        if (cancelled) return;

        // Build day buckets.
        const points: DayPoint[] = [];
        for (let i = 0; i < 14; i++) {
          const d = new Date(start);
          d.setDate(start.getDate() + i);
          const iso = d.toISOString().slice(0, 10);
          points.push({
            iso,
            label: d.toLocaleDateString(undefined, { weekday: "narrow" }),
            workouts: 0,
            meals: 0,
          });
        }
        const idxByIso = new Map(points.map((p, i) => [p.iso, i]));
        for (const s of sched) {
          if (s.completed) {
            const i = idxByIso.get(s.scheduled_date);
            if (i !== undefined) points[i].workouts += 1;
          }
        }
        for (const f of foods) {
          const i = idxByIso.get(f.eaten_on);
          if (i !== undefined) points[i].meals += 1;
        }
        setDays(points);

        // Group weights by exercise (top 3 by recent activity).
        const byEx = new Map<string, { d: string; w: number }[]>();
        for (const w of weights) {
          if (!byEx.has(w.exercise)) byEx.set(w.exercise, []);
          byEx.get(w.exercise)!.push({ d: w.performed_on, w: w.weight_kg });
        }
        const series = Array.from(byEx.entries())
          .map(([ex, rows]) => ({
            ex,
            data: rows
              .sort((a, b) => +new Date(a.d) - +new Date(b.d))
              .slice(-12),
          }))
          .filter((s) => s.data.length >= 2)
          .slice(0, 3);
        setWeightSeries(series);

        setTotals({
          workouts: sched.filter((s) => s.completed).length,
          meals: foods.length,
          sets: weights.length,
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nav]);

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
          LAST 14 DAYS
        </div>
      </div>

      <div className="mt-6">
        <div className="text-stencil text-[10px] tracking-[0.25em]" style={{ color: "var(--color-ember)" }}>
          PROGRESS
        </div>
        <h1 className="text-display text-3xl mt-1.5 leading-tight">Your Trend</h1>
        <p className="text-mono text-[12px] text-muted-foreground mt-2">
          Consistency, work, and load — at a glance.
        </p>
      </div>

      {/* Quick stats */}
      <div className="mt-5 grid grid-cols-3 gap-2">
        <Stat icon={Activity} label="WORKOUTS" value={totals.workouts} />
        <Stat icon={Dumbbell} label="SETS" value={totals.sets} />
        <Stat icon={Flame} label="MEALS" value={totals.meals} />
      </div>

      {loading ? (
        <div className="mt-6 text-mono text-xs text-muted-foreground">Loading…</div>
      ) : (
        <>
          {/* Activity bar chart */}
          <div className="mt-6 card-iron p-4">
            <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
              CONSISTENCY
            </div>
            <ActivityBars days={days} />
          </div>

          {/* Strength progression */}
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
        </>
      )}
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  value: number;
}) {
  return (
    <div className="card-iron p-3">
      <div className="flex items-center gap-1.5 text-muted-foreground" style={{ color: "var(--color-ember)" }}>
        <Icon size={12} />
      </div>
      <div className="text-display text-xl mt-1">{value}</div>
      <div className="text-stencil text-[9px] tracking-[0.2em] text-muted-foreground mt-0.5">
        {label}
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

// Range query helper for foods.
async function listFoodEntriesRange(
  fromISO: string,
  toISO: string,
): Promise<{ eaten_on: string }[]> {
  const { data, error } = await supabase
    .from("food_entries")
    .select("eaten_on")
    .gte("eaten_on", fromISO)
    .lte("eaten_on", toISO)
    .limit(500);
  if (error) return [];
  return (data ?? []) as { eaten_on: string }[];
}
