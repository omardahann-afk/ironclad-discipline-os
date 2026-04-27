// Manual AI Train — workout builder.
// User defines exercises, sets, reps/time, and rest. On submit we hand off to
// the SAME plan-based Live Coach engine that powers Auto Train.

import { useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  Plus,
  Minus,
  Trash2,
  Hand,
  Dumbbell,
  Flame,
  Activity,
  Timer,
} from "lucide-react";
import type { Exercise, WorkoutDay, WorkoutPlan } from "../lib/workoutPlan";
import {
  clearManualBuilder,
  startLiveCoach,
} from "../lib/liveCoachLaunch";

type DraftExercise = {
  id: string;
  name: string;
  sets: number;
  mode: "reps" | "time"; // reps count vs timed hold
  amount: number; // reps count OR seconds
  rest: number; // seconds
};

const EXERCISE_PRESETS: { name: string; mode: "reps" | "time"; amount: number; icon: "dumbbell" | "flame" | "activity" | "timer" }[] = [
  { name: "Push-ups", mode: "reps", amount: 12, icon: "dumbbell" },
  { name: "Bodyweight Squats", mode: "reps", amount: 15, icon: "activity" },
  { name: "Reverse Lunges", mode: "reps", amount: 10, icon: "activity" },
  { name: "Pull-ups", mode: "reps", amount: 8, icon: "dumbbell" },
  { name: "Plank Hold", mode: "time", amount: 30, icon: "timer" },
  { name: "Wall Sit", mode: "time", amount: 45, icon: "timer" },
  { name: "Mountain Climbers", mode: "time", amount: 30, icon: "flame" },
  { name: "Burpees", mode: "reps", amount: 10, icon: "flame" },
  { name: "Bench Press", mode: "reps", amount: 8, icon: "dumbbell" },
  { name: "Deadlift", mode: "reps", amount: 5, icon: "dumbbell" },
  { name: "Overhead Press", mode: "reps", amount: 8, icon: "dumbbell" },
  { name: "Barbell Row", mode: "reps", amount: 10, icon: "dumbbell" },
];

let counter = 0;
function nextId() {
  counter += 1;
  return `ex-${Date.now()}-${counter}`;
}

function toExercise(d: DraftExercise): Exercise {
  return {
    name: d.name,
    sets: d.sets,
    reps: d.mode === "time" ? `${d.amount}s` : String(d.amount),
    rest: `${d.rest}s`,
    weight: "user-defined",
  };
}

export function ManualWorkoutBuilder({ onClose }: { onClose: () => void }) {
  const [drafts, setDrafts] = useState<DraftExercise[]>([]);
  const [showPresets, setShowPresets] = useState(true);
  const [customName, setCustomName] = useState("");

  const addPreset = (preset: typeof EXERCISE_PRESETS[number]) => {
    setDrafts((d) => [
      ...d,
      {
        id: nextId(),
        name: preset.name,
        sets: 3,
        mode: preset.mode,
        amount: preset.amount,
        rest: 60,
      },
    ]);
    setShowPresets(false);
  };

  const addCustom = () => {
    const name = customName.trim();
    if (!name) return;
    setDrafts((d) => [
      ...d,
      {
        id: nextId(),
        name,
        sets: 3,
        mode: "reps",
        amount: 10,
        rest: 60,
      },
    ]);
    setCustomName("");
    setShowPresets(false);
  };

  const update = (id: string, patch: Partial<DraftExercise>) => {
    setDrafts((d) => d.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  };

  const remove = (id: string) => {
    setDrafts((d) => d.filter((x) => x.id !== id));
  };

  const handleClose = () => {
    clearManualBuilder();
    onClose();
  };

  const handleStart = () => {
    if (drafts.length === 0) return;
    const exercises: Exercise[] = drafts.map(toExercise);
    const day: WorkoutDay = {
      day: "Custom Session",
      focus: "User-built workout — same engine as Auto Train.",
      exercises,
    };
    const plan: WorkoutPlan = {
      title: "Manual AI Session",
      goal: "discipline",
      weeks: 1,
      sessionMinutes: Math.max(10, drafts.reduce((m, d) => m + d.sets * 2, 0)),
      location: "anywhere",
      experience: "any",
      progression:
        "Repeat your custom plan and add a rep, a set, or 5–10 seconds of hold each week.",
      days: [day],
      nextAction: "Tap START SESSION. Move through every set.",
    };
    startLiveCoach(plan, 0);
    if (typeof window !== "undefined") window.location.reload();
  };

  const totalSets = drafts.reduce((s, d) => s + d.sets, 0);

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
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
          aria-label="Back"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex-1 text-center">
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            MANUAL AI TRAIN
          </div>
          <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
            Build your workout
          </div>
        </div>
        <div className="w-9" />
      </header>

      <main className="flex-1 px-4 pt-5 pb-32 max-w-xl mx-auto w-full overflow-y-auto">
        {/* Title */}
        <div className="mb-5">
          <h1 className="text-display text-[26px] leading-[1.05]">
            Build your <br />
            <span style={{ color: "var(--color-ember)" }}>workout.</span>
          </h1>
          <p className="text-mono text-[11px] text-muted-foreground mt-2 max-w-[34ch]">
            Add exercises, sets, reps or hold time. Same coaching engine as Auto Train — you just choose the moves.
          </p>
        </div>

        {/* Current workout list */}
        {drafts.length > 0 && (
          <div className="space-y-3 mb-5">
            {drafts.map((d, i) => (
              <DraftCard
                key={d.id}
                draft={d}
                index={i + 1}
                onChange={(patch) => update(d.id, patch)}
                onRemove={() => remove(d.id)}
              />
            ))}
          </div>
        )}

        {/* Add-exercise area */}
        <div
          className="rounded-2xl p-4"
          style={{
            background: "oklch(0.13 0.005 270)",
            border: "1px solid oklch(0.24 0.01 270)",
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="text-stencil text-[10px] tracking-[0.18em]">
              ADD EXERCISE
            </div>
            <button
              onClick={() => setShowPresets((s) => !s)}
              className="text-mono text-[10px] text-muted-foreground underline"
            >
              {showPresets ? "Hide presets" : "Show presets"}
            </button>
          </div>

          {showPresets && (
            <div className="grid grid-cols-2 gap-2 mb-3">
              {EXERCISE_PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => addPreset(p)}
                  className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left active:scale-[0.98] transition"
                  style={{
                    background: "oklch(0.17 0.008 270)",
                    border: "1px solid oklch(0.28 0.01 270)",
                  }}
                >
                  <PresetIcon kind={p.icon} />
                  <div className="min-w-0 flex-1">
                    <div className="text-mono text-[11px] truncate">{p.name}</div>
                    <div className="text-stencil text-[9px] text-muted-foreground tracking-[0.15em]">
                      {p.mode === "time" ? `${p.amount}s` : `${p.amount} REPS`}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Custom add */}
          <div className="flex gap-2">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addCustom()}
              placeholder="Quick add (e.g. Curls)"
              className="flex-1 rounded-xl px-3 py-2.5 text-mono text-[12px] bg-transparent outline-none"
              style={{
                background: "oklch(0.17 0.008 270)",
                border: "1px solid oklch(0.28 0.01 270)",
                color: "var(--color-foreground)",
              }}
            />
            <button
              onClick={addCustom}
              disabled={!customName.trim()}
              className="rounded-xl px-4 flex items-center gap-1.5 active:scale-95 transition disabled:opacity-40"
              style={{
                background: "oklch(0.18 0.008 270)",
                border: "1px solid oklch(0.30 0.01 270)",
              }}
              aria-label="Add"
            >
              <Plus size={14} />
              <span className="text-stencil text-[10px] tracking-[0.15em]">ADD</span>
            </button>
          </div>
        </div>

        {drafts.length === 0 && (
          <div className="mt-5 text-center text-mono text-[11px] text-muted-foreground">
            Pick a preset or quick-add to begin.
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
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Hand size={12} className="text-muted-foreground" />
              <div className="text-stencil text-[10px] tracking-[0.18em] text-muted-foreground">
                {drafts.length} EXERCISE{drafts.length === 1 ? "" : "S"} · {totalSets} SET{totalSets === 1 ? "" : "S"}
              </div>
            </div>
          </div>
          <button
            onClick={handleStart}
            disabled={drafts.length === 0}
            className="w-full flex items-center justify-center gap-2 rounded-2xl py-4 active:scale-[0.98] transition disabled:opacity-40"
            style={{
              background:
                "linear-gradient(180deg, oklch(0.82 0.16 60), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
              boxShadow: "0 12px 30px -14px oklch(0.62 0.22 40 / 0.7)",
            }}
          >
            <span className="text-stencil text-sm tracking-[0.2em]">START SESSION</span>
            <ArrowRight size={16} strokeWidth={2.75} />
          </button>
        </div>
      </footer>
    </div>
  );
}

function PresetIcon({ kind }: { kind: "dumbbell" | "flame" | "activity" | "timer" }) {
  const cls = "shrink-0";
  const color = "var(--color-ember)";
  if (kind === "dumbbell") return <Dumbbell size={16} className={cls} style={{ color }} />;
  if (kind === "flame") return <Flame size={16} className={cls} style={{ color }} />;
  if (kind === "timer") return <Timer size={16} className={cls} style={{ color }} />;
  return <Activity size={16} className={cls} style={{ color }} />;
}

function DraftCard({
  draft,
  index,
  onChange,
  onRemove,
}: {
  draft: DraftExercise;
  index: number;
  onChange: (patch: Partial<DraftExercise>) => void;
  onRemove: () => void;
}) {
  return (
    <div
      className="rounded-2xl p-4"
      style={{
        background: "oklch(0.13 0.005 270)",
        border: "1px solid oklch(0.26 0.01 270)",
      }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div
            className="text-stencil text-[10px] px-2 py-1 rounded-md tracking-[0.15em] shrink-0"
            style={{
              background: "oklch(0.18 0.008 270)",
              color: "var(--color-ember)",
            }}
          >
            {String(index).padStart(2, "0")}
          </div>
          <input
            type="text"
            value={draft.name}
            onChange={(e) => onChange({ name: e.target.value })}
            className="flex-1 min-w-0 bg-transparent outline-none text-display text-[16px] truncate"
            style={{ color: "var(--color-foreground)" }}
          />
        </div>
        <button
          onClick={onRemove}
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

      {/* Mode toggle */}
      <div className="grid grid-cols-2 gap-1.5 mb-3 p-1 rounded-xl"
        style={{ background: "oklch(0.10 0.005 270)" }}
      >
        <ModeBtn
          label="REPS"
          active={draft.mode === "reps"}
          onClick={() => onChange({ mode: "reps", amount: draft.mode === "time" ? 10 : draft.amount })}
        />
        <ModeBtn
          label="TIME"
          active={draft.mode === "time"}
          onClick={() => onChange({ mode: "time", amount: draft.mode === "reps" ? 30 : draft.amount })}
        />
      </div>

      {/* Numeric controls */}
      <div className="grid grid-cols-3 gap-2">
        <Stepper
          label="SETS"
          value={draft.sets}
          suffix=""
          min={1}
          max={10}
          step={1}
          onChange={(v) => onChange({ sets: v })}
        />
        <Stepper
          label={draft.mode === "time" ? "TIME" : "REPS"}
          value={draft.amount}
          suffix={draft.mode === "time" ? "s" : ""}
          min={draft.mode === "time" ? 5 : 1}
          max={draft.mode === "time" ? 600 : 100}
          step={draft.mode === "time" ? 5 : 1}
          onChange={(v) => onChange({ amount: v })}
        />
        <Stepper
          label="REST"
          value={draft.rest}
          suffix="s"
          min={0}
          max={300}
          step={15}
          onChange={(v) => onChange({ rest: v })}
        />
      </div>
    </div>
  );
}

function ModeBtn({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="rounded-lg py-2 text-stencil text-[10px] tracking-[0.18em] transition"
      style={{
        background: active
          ? "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))"
          : "transparent",
        color: active ? "oklch(0.13 0.005 270)" : "var(--color-muted-foreground)",
      }}
    >
      {label}
    </button>
  );
}

function Stepper({
  label,
  value,
  suffix,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  suffix: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const dec = () => onChange(Math.max(min, value - step));
  const inc = () => onChange(Math.min(max, value + step));
  return (
    <div
      className="rounded-xl p-2"
      style={{
        background: "oklch(0.10 0.005 270)",
        border: "1px solid oklch(0.22 0.01 270)",
      }}
    >
      <div className="text-stencil text-[9px] text-muted-foreground tracking-[0.18em] text-center mb-1">
        {label}
      </div>
      <div className="flex items-center justify-between gap-1">
        <button
          onClick={dec}
          className="w-7 h-7 rounded-md flex items-center justify-center active:scale-90 transition"
          style={{ background: "oklch(0.17 0.008 270)" }}
          aria-label={`Decrease ${label}`}
        >
          <Minus size={12} />
        </button>
        <div className="text-display tabular-nums text-[16px] text-center">
          {value}
          {suffix}
        </div>
        <button
          onClick={inc}
          className="w-7 h-7 rounded-md flex items-center justify-center active:scale-90 transition"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
          aria-label={`Increase ${label}`}
        >
          <Plus size={12} />
        </button>
      </div>
    </div>
  );
}
