// Manual AI Train — FAST builder.
// Goal: user starts a workout in under 5 seconds.
// - 3 quick presets (Full Body / Upper / Lower) OR
// - tap-to-add from a flat exercise list
// Defaults: 3 sets · 10 reps (or 30s) · 60s rest. Adjustable mid-session.

import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  Plus,
  Trash2,
  Search,
  X,
} from "lucide-react";
import type { Exercise, WorkoutDay, WorkoutPlan } from "../lib/workoutPlan";
import { clearManualBuilder, startLiveCoach } from "../lib/liveCoachLaunch";

type Mode = "reps" | "time";
type Item = { id: string; name: string; mode: Mode };

const DEFAULTS = { sets: 3, reps: 10, time: 30, rest: 60 };

// Flat tap-to-add list. Order = quick scan order.
const LIBRARY: Item[] = [
  { id: "pushup", name: "Push-ups", mode: "reps" },
  { id: "squat", name: "Bodyweight Squats", mode: "reps" },
  { id: "lunge", name: "Reverse Lunges", mode: "reps" },
  { id: "pullup", name: "Pull-ups", mode: "reps" },
  { id: "dip", name: "Dips", mode: "reps" },
  { id: "burpee", name: "Burpees", mode: "reps" },
  { id: "row", name: "Barbell Row", mode: "reps" },
  { id: "bench", name: "Bench Press", mode: "reps" },
  { id: "ohp", name: "Overhead Press", mode: "reps" },
  { id: "dl", name: "Deadlift", mode: "reps" },
  { id: "curl", name: "Curls", mode: "reps" },
  { id: "situp", name: "Sit-ups", mode: "reps" },
  { id: "plank", name: "Plank Hold", mode: "time" },
  { id: "wallsit", name: "Wall Sit", mode: "time" },
  { id: "mc", name: "Mountain Climbers", mode: "time" },
  { id: "highknees", name: "High Knees", mode: "time" },
];

const PRESETS: Record<"Full Body" | "Upper" | "Lower", string[]> = {
  "Full Body": ["squat", "pushup", "row", "plank", "mc"],
  Upper: ["pushup", "pullup", "ohp", "row", "dip"],
  Lower: ["squat", "lunge", "dl", "wallsit", "mc"],
};

let ctr = 0;
const nextId = () => `q-${Date.now()}-${++ctr}`;

type Draft = { id: string; name: string; mode: Mode };

function toExercise(d: Draft): Exercise {
  return {
    name: d.name,
    sets: DEFAULTS.sets,
    reps: d.mode === "time" ? `${DEFAULTS.time}s` : String(DEFAULTS.reps),
    rest: `${DEFAULTS.rest}s`,
    weight: "user-defined",
  };
}

export function ManualWorkoutBuilder({ onClose }: { onClose: () => void }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [picker, setPicker] = useState(false);
  const [query, setQuery] = useState("");

  const addItem = (item: Item) => {
    setDrafts((d) => [...d, { id: nextId(), name: item.name, mode: item.mode }]);
  };

  const addCustom = (name: string) => {
    const n = name.trim();
    if (!n) return;
    setDrafts((d) => [...d, { id: nextId(), name: n, mode: "reps" }]);
  };

  const remove = (id: string) => setDrafts((d) => d.filter((x) => x.id !== id));

  const usePreset = (key: keyof typeof PRESETS) => {
    const items = PRESETS[key]
      .map((id) => LIBRARY.find((l) => l.id === id))
      .filter(Boolean) as Item[];
    setDrafts(items.map((it) => ({ id: nextId(), name: it.name, mode: it.mode })));
  };

  const handleStart = () => {
    if (drafts.length === 0) return;
    const exercises: Exercise[] = drafts.map(toExercise);
    const day: WorkoutDay = {
      day: "Custom Session",
      focus: "User-built — same engine as Auto Train.",
      exercises,
    };
    const plan: WorkoutPlan = {
      title: "Manual AI Session",
      goal: "discipline",
      weeks: 1,
      sessionMinutes: Math.max(10, drafts.length * 6),
      location: "anywhere",
      experience: "any",
      progression: "Add a rep, set, or 5–10s of hold each week.",
      days: [day],
      nextAction: "Tap START. Move through every set.",
    };
    startLiveCoach(plan, 0);
    if (typeof window !== "undefined") window.location.reload();
  };

  const handleClose = () => {
    clearManualBuilder();
    onClose();
  };

  return (
    <div className="min-h-dvh flex flex-col" style={{ background: "oklch(0.09 0.005 270)" }}>
      {/* Top bar */}
      <header
        className="px-3 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center gap-2"
        style={{ borderBottom: "1px solid oklch(0.20 0.01 270)" }}
      >
        <button
          onClick={handleClose}
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
          aria-label="Back"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex-1 text-center">
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            MANUAL AI TRAIN
          </div>
        </div>
        <div className="w-9" />
      </header>

      <main className="flex-1 px-4 pt-5 pb-32 max-w-xl mx-auto w-full overflow-y-auto">
        {/* Quick presets — only show if list empty */}
        {drafts.length === 0 && (
          <>
            <div className="text-stencil text-[10px] tracking-[0.18em] text-muted-foreground mb-2">
              QUICK PICK
            </div>
            <div className="grid grid-cols-3 gap-2 mb-5">
              {(Object.keys(PRESETS) as Array<keyof typeof PRESETS>).map((k) => (
                <button
                  key={k}
                  onClick={() => usePreset(k)}
                  className="rounded-2xl py-4 px-2 text-center active:scale-[0.97] transition"
                  style={{
                    background: "oklch(0.14 0.006 270)",
                    border: "1px solid oklch(0.28 0.01 270)",
                  }}
                >
                  <div className="text-display text-[14px] leading-tight">{k}</div>
                  <div className="text-stencil text-[9px] text-muted-foreground tracking-[0.15em] mt-1">
                    5 MOVES
                  </div>
                </button>
              ))}
            </div>
            <div className="text-mono text-[11px] text-muted-foreground text-center mb-3">
              or build your own
            </div>
          </>
        )}

        {/* Add exercise — primary action */}
        <button
          onClick={() => {
            setPicker(true);
            setQuery("");
          }}
          className="w-full flex items-center justify-center gap-2 rounded-2xl py-4 active:scale-[0.98] transition mb-4"
          style={{
            background: "oklch(0.16 0.008 270)",
            border: "1px dashed oklch(0.45 0.10 50 / 0.55)",
            color: "var(--color-ember)",
          }}
        >
          <Plus size={16} strokeWidth={2.5} />
          <span className="text-stencil text-[12px] tracking-[0.2em]">ADD EXERCISE</span>
        </button>

        {/* Selected list */}
        {drafts.length > 0 && (
          <div className="space-y-2">
            {drafts.map((d, i) => (
              <div
                key={d.id}
                className="flex items-center gap-3 rounded-xl px-3 py-3"
                style={{
                  background: "oklch(0.13 0.005 270)",
                  border: "1px solid oklch(0.24 0.01 270)",
                }}
              >
                <div
                  className="text-stencil text-[10px] px-2 py-1 rounded-md tracking-[0.15em] shrink-0"
                  style={{ background: "oklch(0.18 0.008 270)", color: "var(--color-ember)" }}
                >
                  {String(i + 1).padStart(2, "0")}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-display text-[15px] truncate">{d.name}</div>
                  <div className="text-mono text-[10px] text-muted-foreground">
                    {DEFAULTS.sets} × {d.mode === "time" ? `${DEFAULTS.time}s` : `${DEFAULTS.reps}`} · rest {DEFAULTS.rest}s
                  </div>
                </div>
                <button
                  onClick={() => remove(d.id)}
                  className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    background: "oklch(0.18 0.008 270)",
                    border: "1px solid oklch(0.30 0.01 270)",
                    color: "oklch(0.78 0.18 30)",
                  }}
                  aria-label="Remove"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <div className="text-mono text-[10px] text-muted-foreground text-center pt-2">
              Adjust sets / reps / rest during the workout.
            </div>
          </div>
        )}
      </main>

      {/* Sticky start bar */}
      <footer
        className="fixed bottom-0 left-0 right-0 px-4 pb-[max(env(safe-area-inset-bottom),14px)] pt-3"
        style={{
          borderTop: "1px solid oklch(0.22 0.01 270)",
          background: "oklch(0.10 0.005 270)",
        }}
      >
        <div className="max-w-xl mx-auto">
          <button
            onClick={handleStart}
            disabled={drafts.length === 0}
            className="w-full flex items-center justify-center gap-2 rounded-2xl py-4 active:scale-[0.98] transition disabled:opacity-40"
            style={{
              background: "linear-gradient(180deg, oklch(0.82 0.16 60), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
              boxShadow: "0 12px 30px -14px oklch(0.62 0.22 40 / 0.7)",
            }}
          >
            <span className="text-stencil text-sm tracking-[0.2em]">START WORKOUT</span>
            <ArrowRight size={16} strokeWidth={2.75} />
          </button>
        </div>
      </footer>

      {picker && (
        <ExercisePicker
          query={query}
          setQuery={setQuery}
          onPick={(item) => {
            addItem(item);
            setPicker(false);
          }}
          onPickCustom={(name) => {
            addCustom(name);
            setPicker(false);
          }}
          onClose={() => setPicker(false)}
        />
      )}
    </div>
  );
}

function ExercisePicker({
  query,
  setQuery,
  onPick,
  onPickCustom,
  onClose,
}: {
  query: string;
  setQuery: (s: string) => void;
  onPick: (item: Item) => void;
  onPickCustom: (name: string) => void;
  onClose: () => void;
}) {
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LIBRARY;
    return LIBRARY.filter((l) => l.name.toLowerCase().includes(q));
  }, [query]);

  const hasCustom =
    query.trim().length > 0 &&
    !LIBRARY.some((l) => l.name.toLowerCase() === query.trim().toLowerCase());

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      style={{ background: "oklch(0.09 0.005 270)" }}
    >
      <header
        className="px-3 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center gap-2"
        style={{ borderBottom: "1px solid oklch(0.20 0.01 270)" }}
      >
        <button
          onClick={onClose}
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
          aria-label="Close"
        >
          <X size={16} />
        </button>
        <div
          className="flex-1 flex items-center gap-2 rounded-xl px-3 py-2"
          style={{
            background: "oklch(0.14 0.006 270)",
            border: "1px solid oklch(0.28 0.01 270)",
          }}
        >
          <Search size={14} className="text-muted-foreground shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                if (filtered[0]) onPick(filtered[0]);
                else if (hasCustom) onPickCustom(query);
              }
            }}
            placeholder="Search or type an exercise"
            className="flex-1 bg-transparent outline-none text-mono text-[12px]"
            style={{ color: "var(--color-foreground)" }}
          />
        </div>
      </header>
      <div className="flex-1 overflow-y-auto px-3 py-3">
        {hasCustom && (
          <button
            onClick={() => onPickCustom(query)}
            className="w-full flex items-center justify-between rounded-xl px-3 py-3 mb-2 active:scale-[0.99] transition"
            style={{
              background: "oklch(0.16 0.008 270)",
              border: "1px dashed oklch(0.45 0.10 50 / 0.55)",
            }}
          >
            <div className="text-mono text-[12px]" style={{ color: "var(--color-ember)" }}>
              Add “{query.trim()}”
            </div>
            <Plus size={14} style={{ color: "var(--color-ember)" }} />
          </button>
        )}
        <div className="space-y-1.5">
          {filtered.map((it) => (
            <button
              key={it.id}
              onClick={() => onPick(it)}
              className="w-full flex items-center justify-between rounded-xl px-3 py-3 active:scale-[0.99] transition"
              style={{
                background: "oklch(0.13 0.005 270)",
                border: "1px solid oklch(0.24 0.01 270)",
              }}
            >
              <div className="text-display text-[15px]">{it.name}</div>
              <div
                className="text-stencil text-[9px] tracking-[0.15em] text-muted-foreground"
              >
                {it.mode === "time" ? "TIMED" : "REPS"}
              </div>
            </button>
          ))}
          {filtered.length === 0 && !hasCustom && (
            <div className="text-mono text-[11px] text-muted-foreground text-center py-8">
              No matches.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
