import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useApp, computeScore, totalPossible } from "../lib/store";
import { Check, Edit3, AlertTriangle, ShieldCheck, Lock, Pencil, Plus, Target } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import * as Lucide from "lucide-react";
import { AuthGate } from "../components/AuthGate";
import { GoalEditSheet } from "../components/GoalEditSheet";
import { LiveCoachCard } from "../components/LiveCoachCard";

const NEW_GOAL_ID = "__new__";

export const Route = createFileRoute("/goals")({
  head: () => ({
    meta: [{ title: "Goals — IRONCLAD" }, { name: "description", content: "Manage your daily goals and weights." }],
  }),
  component: () => (
    <AuthGate>
      <Goals />
    </AuthGate>
  ),
});

function Goals() {
  const { state, setState } = useApp();
  const [editing, setEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  if (!state.onboarded) return <Navigate to="/" />;
  const score = computeScore(state.goals);
  const possible = totalPossible(state.goals);

  const toggle = (id: string) =>
    setState((s) => ({
      ...s,
      goals: s.goals.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g)),
    }));

  return (
    <div className="px-5 pt-8">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-stencil text-[10px] text-muted-foreground">Loadout</div>
          <h1 className="text-display text-3xl mt-0.5">Goals</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setEditing((e) => !e)}
            className="card-iron px-3 py-2 text-stencil text-[10px] flex items-center gap-1.5"
          >
            <Edit3 size={12} /> {editing ? "Done" : "Edit"}
          </button>
          <button
            onClick={() => setEditingId(NEW_GOAL_ID)}
            aria-label="Add Goal"
            title="Add Goal"
            className="w-9 h-9 rounded-xl flex items-center justify-center active:scale-95 transition"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
              boxShadow: "0 0 16px -4px oklch(0.72 0.20 55 / 0.6)",
            }}
          >
            <Plus size={18} strokeWidth={2.75} />
          </button>
        </div>
      </div>

      {/* Live Coach quick-launch */}
      <div className="mt-4">
        <LiveCoachCard variant="compact" />
      </div>

      {/* critical-tasks header */}
      {(() => {
        const criticals = state.goals.filter((g) => g.critical);
        const criticalsLeft = criticals.filter((g) => !g.completed).length;
        const allDone = criticals.length > 0 && criticalsLeft === 0;
        return (
          <div
            className="mt-5 rounded-2xl p-4"
            style={{
              background: allDone
                ? "linear-gradient(135deg, oklch(0.22 0.10 150 / 0.35), oklch(0.15 0.008 270))"
                : "linear-gradient(135deg, oklch(0.30 0.18 25 / 0.45), oklch(0.15 0.008 270))",
              border: `1px solid ${allDone ? "oklch(0.50 0.16 150 / 0.55)" : "oklch(0.58 0.24 25 / 0.55)"}`,
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  background: allDone
                    ? "oklch(0.50 0.16 150 / 0.22)"
                    : "oklch(0.58 0.24 25 / 0.22)",
                  color: allDone ? "oklch(0.78 0.16 150)" : "oklch(0.85 0.18 30)",
                }}
              >
                {allDone ? <ShieldCheck size={20} /> : <AlertTriangle size={20} />}
              </div>
              <div className="flex-1 min-w-0">
                <div
                  className="text-stencil text-[10px]"
                  style={{ color: allDone ? "oklch(0.78 0.16 150)" : "oklch(0.85 0.18 30)" }}
                >
                  {allDone ? "Criticals Cleared" : `${criticalsLeft} CRITICAL TASK${criticalsLeft === 1 ? "" : "S"} LEFT`}
                </div>
                <div className="text-display text-base mt-0.5 leading-tight">
                  {allDone ? "Streak armored. Push the rest." : "Fail day if not completed."}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <div
        className="mt-5 rounded-2xl p-5 relative overflow-hidden"
        style={{
          background: "linear-gradient(135deg, oklch(0.20 0.02 50) 0%, oklch(0.16 0.008 270) 70%)",
          border: "1px solid oklch(0.32 0.04 50)",
        }}
      >
        <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          Mission
        </div>
        <div className="text-display text-lg mt-2 leading-snug">
          "{state.mission || "Set your mission in Settings."}"
        </div>
      </div>

      {/* live score bar */}
      <div className="mt-5 card-iron p-4">
        <div className="flex items-center justify-between text-stencil text-[10px] text-muted-foreground">
          <span>Today's Progress</span>
          <span>
            <span className="text-foreground tabular-nums">{score}</span> / {possible}
          </span>
        </div>
        <div className="mt-2 h-2 rounded-full overflow-hidden" style={{ background: "oklch(0.22 0.008 270)" }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${(score / Math.max(possible, 1)) * 100}%`,
              background: "linear-gradient(90deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            }}
          />
        </div>
      </div>

      {state.goals.length === 0 && (
        <button
          onClick={() => setEditingId(NEW_GOAL_ID)}
          className="mt-5 w-full card-iron p-8 flex flex-col items-center gap-3 text-center"
          style={{ borderStyle: "dashed", borderColor: "oklch(0.32 0.04 50)" }}
        >
          <div
            className="w-12 h-12 rounded-xl flex items-center justify-center"
            style={{ background: "oklch(0.72 0.20 55 / 0.15)", color: "var(--color-ember)" }}
          >
            <Target size={22} />
          </div>
          <div>
            <div className="text-display text-base">No goals yet</div>
            <div className="text-xs text-muted-foreground mt-1">
              Tap to create your first goal. Set the line. Hold it.
            </div>
          </div>
        </button>
      )}

      <div className="mt-5 space-y-2">
        {state.goals.map((g) => {
          const Icon = (Lucide as any)[g.icon] ?? Lucide.Circle;
          const cardBody = (
            <>
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: g.completed ? "oklch(0.72 0.20 55 / 0.18)" : "oklch(0.22 0.008 270)",
                    color: g.completed ? "var(--color-ember)" : "var(--color-iron)",
                  }}
                >
                  <Icon size={20} />
                </div>
                <div className="flex-1 min-w-0 text-left">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="text-display">{g.title}</div>
                    {g.critical && (
                      <span
                        className="text-stencil text-[9px] px-1.5 py-0.5 rounded"
                        style={{ background: "oklch(0.62 0.22 25 / 0.18)", color: "oklch(0.78 0.2 30)" }}
                      >
                        Critical
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">{g.target || "—"}</div>
                </div>
                {editing ? (
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                    style={{
                      background: "oklch(0.22 0.008 270)",
                      color: "var(--color-ember)",
                    }}
                  >
                    <Pencil size={14} />
                  </div>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(g.id);
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center border-2 shrink-0"
                    style={{
                      borderColor: g.completed ? "var(--color-ember)" : "oklch(0.35 0.01 270)",
                      background: g.completed ? "var(--color-ember)" : "transparent",
                      color: g.completed ? "oklch(0.13 0.005 270)" : "transparent",
                    }}
                  >
                    {g.completed && <Check size={16} strokeWidth={3} />}
                  </button>
                )}
              </div>

              <div className="mt-2 flex items-center justify-between">
                <div className="text-mono text-[11px] text-muted-foreground">
                  {g.weight} pts
                </div>
                <div
                  className="text-mono text-[11px]"
                  style={{ color: g.completed ? "var(--color-success)" : "var(--color-muted-foreground)" }}
                >
                  {editing ? "Tap to edit" : g.completed ? `+${g.weight}` : "—"}
                </div>
              </div>
            </>
          );

          return editing ? (
            <button
              key={g.id}
              onClick={() => setEditingId(g.id)}
              className="card-iron p-4 w-full block text-left"
              style={{ borderColor: "oklch(0.32 0.04 50)" }}
            >
              {cardBody}
            </button>
          ) : (
            <div key={g.id} className="card-iron p-4">
              {cardBody}
            </div>
          );
        })}
      </div>

      <GoalEditSheet
        goalId={editingId}
        open={editingId !== null}
        onClose={() => setEditingId(null)}
      />

      {/* SECURE STREAK button — locked until criticals are done */}
      {(() => {
        const criticals = state.goals.filter((g) => g.critical);
        const criticalsLeft = criticals.filter((g) => !g.completed).length;
        const locked = criticalsLeft > 0;
        return (
          <button
            disabled={locked}
            onClick={() => {
              if (locked) return;
              toast("Streak armored.", {
                description: `Criticals locked at ${score}/${possible}.`,
                icon: <ShieldCheck size={16} color="oklch(0.74 0.16 150)" />,
              });
            }}
            className="mt-6 mb-2 w-full flex items-center justify-between rounded-2xl px-6 py-5 transition active:scale-[0.99] disabled:active:scale-100"
            style={
              locked
                ? {
                    background: "oklch(0.18 0.008 270)",
                    border: "1px solid oklch(0.30 0.01 270)",
                    color: "oklch(0.55 0.02 270)",
                    cursor: "not-allowed",
                  }
                : {
                    background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                    color: "oklch(0.13 0.005 270)",
                    boxShadow: "0 0 24px -6px oklch(0.72 0.20 55 / 0.6)",
                  }
            }
          >
            <span className="text-stencil text-sm tracking-[0.2em] flex items-center gap-2">
              {locked ? <Lock size={16} /> : <ShieldCheck size={18} strokeWidth={2.5} />}
              {locked ? `${criticalsLeft} CRITICAL LEFT` : "SECURE STREAK"}
            </span>
            {!locked && <ShieldCheck size={20} strokeWidth={2.5} />}
          </button>
        );
      })()}
    </div>
  );
}
