import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Dumbbell, Plus, Trash2, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import {
  addWeight,
  deleteWeight,
  listWeights,
  type WeightLog,
} from "../lib/weights";
import { supabase } from "../integrations/supabase/client";
import { useMiniTour } from "../hooks/useTutorial";
import { MiniTour } from "../components/tutorial/MiniTour";

export const Route = createFileRoute("/weights")({
  head: () => ({
    meta: [
      { title: "Strength Progress — IRONCLAD" },
      { name: "description", content: "Track the weights you lift." },
    ],
  }),
  component: WeightsPage,
});

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function WeightsPage() {
  const nav = useNavigate();
  const [logs, setLogs] = useState<WeightLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [exercise, setExercise] = useState("");
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("");
  const [sets, setSets] = useState("");
  const [busy, setBusy] = useState(false);
  const tour = useMiniTour("weights", { enabled: !loading });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        nav({ to: "/auth" });
        return;
      }
      try {
        const list = await listWeights(200);
        if (!cancelled) setLogs(list);
      } catch {
        toast.error("Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nav]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!exercise.trim() || !weight) {
      toast.error("Add exercise and weight");
      return;
    }
    setBusy(true);
    try {
      const created = await addWeight({
        exercise: exercise.trim(),
        weight_kg: Number(weight),
        reps: reps ? Number(reps) : 0,
        sets: sets ? Number(sets) : 0,
        performed_on: todayISO(),
      });
      setLogs((p) => [created, ...p]);
      setWeight("");
      setReps("");
      setSets("");
      toast.success("Logged");
    } catch {
      toast.error("Could not save");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    const prev = logs;
    setLogs((p) => p.filter((l) => l.id !== id));
    try {
      await deleteWeight(id);
    } catch {
      setLogs(prev);
      toast.error("Could not delete");
    }
  };

  // Group by exercise to show personal best.
  const byExercise = useMemo(() => {
    const map = new Map<string, { best: number; latest: WeightLog; count: number }>();
    for (const l of logs) {
      const cur = map.get(l.exercise);
      if (!cur) {
        map.set(l.exercise, { best: l.weight_kg, latest: l, count: 1 });
      } else {
        map.set(l.exercise, {
          best: Math.max(cur.best, l.weight_kg),
          latest: cur.latest, // logs are sorted desc → first seen is latest
          count: cur.count + 1,
        });
      }
    }
    return Array.from(map.entries()).sort(
      (a, b) => +new Date(b[1].latest.performed_on) - +new Date(a[1].latest.performed_on),
    );
  }, [logs]);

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
      </div>

      <div className="mt-6">
        <div className="text-stencil text-[10px] tracking-[0.25em]" style={{ color: "var(--color-ember)" }}>
          STRENGTH
        </div>
        <h1 className="text-display text-3xl mt-1.5 leading-tight">Weights Log</h1>
        <p className="text-mono text-[12px] text-muted-foreground mt-2">
          Log a set. See your progression.
        </p>
      </div>

      <form onSubmit={submit} className="mt-5 space-y-3" data-tutorial="weights-input">
        <input
          value={exercise}
          onChange={(e) => setExercise(e.target.value)}
          maxLength={100}
          placeholder="Exercise (e.g. Bench Press)"
          className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base"
        />
        <div className="grid grid-cols-3 gap-2">
          <input
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="kg"
            className="card-iron px-3 py-3 outline-none focus:ember-glow text-base text-center"
          />
          <input
            inputMode="numeric"
            value={reps}
            onChange={(e) => setReps(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="reps"
            className="card-iron px-3 py-3 outline-none focus:ember-glow text-base text-center"
          />
          <input
            inputMode="numeric"
            value={sets}
            onChange={(e) => setSets(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="sets"
            className="card-iron px-3 py-3 outline-none focus:ember-glow text-base text-center"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-full flex items-center justify-between rounded-xl px-5 py-3.5 active:scale-[0.99] transition disabled:opacity-50"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
        >
          <span className="text-stencil text-xs tracking-[0.2em]">
            {busy ? "SAVING…" : "LOG SET"}
          </span>
          <Plus size={16} strokeWidth={2.75} />
        </button>
      </form>

      {/* Per-exercise summary */}
      <div className="mt-6" data-tutorial="weights-history">
        <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-2">
          BY EXERCISE
        </div>
        {loading ? (
          <div className="text-mono text-xs text-muted-foreground">Loading…</div>
        ) : byExercise.length === 0 ? (
          <div className="card-iron p-4 text-mono text-xs text-muted-foreground">
            No sets logged yet.
          </div>
        ) : (
          <div className="space-y-2">
            {byExercise.map(([ex, info]) => (
              <div key={ex} className="card-iron p-4 flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ background: "oklch(0.16 0.01 270)", color: "var(--color-ember)" }}
                  >
                    <Dumbbell size={16} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-display text-base truncate">{ex}</div>
                    <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mt-0.5">
                      {info.count} SETS · LAST {info.latest.performed_on}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className="text-stencil text-[10px] tracking-[0.2em] flex items-center gap-1 justify-end"
                    style={{ color: "var(--color-ember)" }}
                  >
                    <TrendingUp size={11} /> PR
                  </div>
                  <div className="text-display text-lg">{info.best}kg</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent log */}
      <div className="mt-6">
        <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-2">
          RECENT
        </div>
        <div className="space-y-2">
          {logs.slice(0, 20).map((l) => (
            <div
              key={l.id}
              className="card-iron p-3 flex items-center justify-between gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="text-display text-sm truncate">{l.exercise}</div>
                <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
                  {l.performed_on} · {l.weight_kg}kg{l.reps ? ` × ${l.reps}` : ""}
                  {l.sets ? ` × ${l.sets} sets` : ""}
                </div>
              </div>
              <button
                onClick={() => remove(l.id)}
                aria-label="Delete"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground active:scale-95"
                style={{ background: "oklch(0.18 0.008 270)" }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {tour.show && <MiniTour tourKey="weights" onFinish={tour.dismiss} />}
    </div>
  );
}
