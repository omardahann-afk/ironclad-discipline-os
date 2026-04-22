import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useApp, computeScore, totalPossible, streakHeld, todayStr, nextMove } from "../lib/store";
import { ScoreRing } from "../components/ScoreRing";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../components/ui/sheet";
import { Flame, Trophy, ArrowRight, MessageSquare, Check, Zap, ShieldCheck, AlertTriangle } from "lucide-react";
import * as Lucide from "lucide-react";

export const Route = createFileRoute("/home")({
  head: () => ({
    meta: [{ title: "Home — IRONCLAD" }, { name: "description", content: "Your daily discipline dashboard." }],
  }),
  component: Home,
});

function Home() {
  const { state, setState } = useApp();
  const [sheetOpen, setSheetOpen] = useState(false);
  if (!state.onboarded) return <Navigate to="/" />;
  if (state.lastLockInDate !== todayStr()) return <Navigate to="/lockin" />;

  const score = computeScore(state.goals);
  const possible = totalPossible(state.goals);
  const holds = streakHeld(state.goals, state.threshold);
  const next = nextMove(state.goals);
  const missedCriticals = state.goals.filter((g) => g.critical && !g.completed);

  // Status: OFF TRACK if any critical missed and score well below threshold,
  // AT RISK if criticals open OR score below threshold, ON TRACK otherwise.
  const status: "OFF TRACK" | "AT RISK" | "ON TRACK" = (() => {
    if (missedCriticals.length > 0 && score < state.threshold * 0.6) return "OFF TRACK";
    if (missedCriticals.length > 0 || score < state.threshold) return "AT RISK";
    return "ON TRACK";
  })();
  const statusColor =
    status === "OFF TRACK"
      ? "oklch(0.62 0.22 25)" // red
      : status === "AT RISK"
        ? "oklch(0.72 0.20 55)" // ember
        : "oklch(0.74 0.16 150)"; // success green

  const toggle = (id: string) =>
    setState((s) => ({
      ...s,
      goals: s.goals.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g)),
    }));

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Morning";
    if (h < 18) return "Afternoon";
    return "Evening";
  })();

  return (
    <div className="px-5 pt-8">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-stencil text-[10px] text-muted-foreground">
            {greeting}, Operator
          </div>
          <div className="text-display text-2xl mt-0.5">{state.name || "Operator"}</div>
        </div>
        <Link
          to="/chat"
          className="card-iron p-2.5 rounded-xl"
          style={{ borderColor: "oklch(0.30 0.01 270)" }}
        >
          <MessageSquare size={18} />
        </Link>
      </div>

      {/* ring */}
      <div className="mt-6 card-iron p-6 flex flex-col items-center">
        <ScoreRing score={score} threshold={state.threshold} />
        {/* live status pill */}
        <div
          className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-stencil text-[10px]"
          style={{
            background: `color-mix(in oklab, ${statusColor} 14%, transparent)`,
            color: statusColor,
            border: `1px solid color-mix(in oklab, ${statusColor} 45%, transparent)`,
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ background: statusColor, boxShadow: `0 0 8px ${statusColor}` }}
          />
          {status}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 w-full">
          <div className="rounded-xl p-3" style={{ background: "oklch(0.21 0.008 270)" }}>
            <div className="flex items-center gap-1.5 text-stencil text-[10px] text-muted-foreground">
              <Flame size={12} style={{ color: "var(--color-ember)" }} /> Current
            </div>
            <div className="text-display text-2xl tabular-nums mt-1">
              {state.currentStreak}<span className="text-sm text-muted-foreground"> d</span>
            </div>
          </div>
          <div className="rounded-xl p-3" style={{ background: "oklch(0.21 0.008 270)" }}>
            <div className="flex items-center gap-1.5 text-stencil text-[10px] text-muted-foreground">
              <Trophy size={12} /> Best
            </div>
            <div className="text-display text-2xl tabular-nums mt-1">
              {state.bestStreak}<span className="text-sm text-muted-foreground"> d</span>
            </div>
          </div>
        </div>
      </div>

      {/* AI card */}
      <Link to="/chat" className="block mt-4">
        <div
          className="rounded-2xl p-5 relative overflow-hidden"
          style={{
            background:
              "linear-gradient(135deg, oklch(0.22 0.04 50) 0%, oklch(0.16 0.01 270) 60%)",
            border: "1px solid oklch(0.35 0.06 50)",
          }}
        >
          <div
            className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-30"
            style={{ background: "radial-gradient(circle, oklch(0.72 0.20 55), transparent 70%)" }}
          />
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            AI Companion
          </div>
          <div className="text-display text-lg mt-1.5 leading-snug">
            {holds
              ? `You're at ${score}. Threshold cleared. Don't coast — finish.`
              : `${state.threshold - score} points to hold the line. Move now.`}
          </div>
          <div className="mt-3 flex items-center gap-2 text-stencil text-[10px] text-muted-foreground">
            Tap to talk <ArrowRight size={12} />
          </div>
        </div>
      </Link>

      {/* Next Move — sticky, dominant. Sits under score/AI, hovers above goals. */}
      <div className="sticky top-2 z-30 mt-4 -mx-1 px-1">
        {next ? (
          <div
            className="rounded-2xl p-4 backdrop-blur-md shadow-2xl"
            style={{
              background:
                "linear-gradient(135deg, oklch(0.20 0.018 270 / 0.96) 0%, oklch(0.14 0.008 270 / 0.96) 100%)",
              border: `1px solid ${next.critical ? "oklch(0.62 0.22 25 / 0.6)" : "oklch(0.72 0.20 55 / 0.45)"}`,
              boxShadow: next.critical
                ? "0 10px 30px -10px oklch(0.62 0.22 25 / 0.45)"
                : "0 10px 30px -10px oklch(0.72 0.20 55 / 0.35)",
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap size={14} style={{ color: "var(--color-ember)" }} strokeWidth={2.5} />
                <span className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
                  Next Move
                </span>
                {next.critical && (
                  <span
                    className="text-stencil text-[9px] px-1.5 py-0.5 rounded"
                    style={{ background: "oklch(0.62 0.22 25 / 0.22)", color: "oklch(0.82 0.18 30)" }}
                  >
                    Critical
                  </span>
                )}
              </div>
              <div
                className="text-mono text-[11px] px-2 py-0.5 rounded shrink-0"
                style={{ background: "oklch(0.22 0.008 270)", color: "var(--color-iron)" }}
              >
                +{next.weight} pts
              </div>
            </div>

            <div className="mt-2 text-display text-xl leading-tight truncate">{next.title}</div>
            <div className="text-xs text-muted-foreground mt-0.5 truncate">{next.target}</div>

            <button
              onClick={() => toggle(next.id)}
              className="mt-3 w-full flex items-center justify-center gap-2 rounded-xl py-3 active:scale-[0.99] transition"
              style={{
                background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
              }}
            >
              <span className="text-stencil text-sm tracking-[0.18em]">EXECUTE NOW</span>
              <ArrowRight size={18} strokeWidth={2.75} />
            </button>

            <div
              className="mt-2 text-stencil text-[10px] text-center"
              style={{
                color: status === "ON TRACK" ? "var(--color-success)" : "var(--color-ember)",
              }}
            >
              {status === "ON TRACK" ? "Advance the score" : "Protect the streak"}
            </div>
          </div>
        ) : (
          <div
            className="rounded-2xl p-4 text-center backdrop-blur-md"
            style={{
              background: "oklch(0.17 0.006 270 / 0.96)",
              border: "1px solid oklch(0.27 0.008 270)",
              color: "var(--color-success)",
            }}
          >
            <div className="text-display text-base">All goals closed.</div>
            <div className="text-stencil text-[10px] mt-1 text-muted-foreground">
              Hold the standard
            </div>
          </div>
        )}
      </div>

      {/* goals */}
      <div className="mt-6 flex items-center justify-between">
        <div className="text-stencil text-xs">Today's Goals</div>
        <div className="text-mono text-xs text-muted-foreground">
          {state.goals.filter((g) => g.completed).length}/{state.goals.length}
        </div>
      </div>

      <div className="mt-3 space-y-2">
        {state.goals.map((g) => {
          const Icon = (Lucide as any)[g.icon] ?? Lucide.Circle;
          return (
            <button
              key={g.id}
              onClick={() => toggle(g.id)}
              className="w-full card-iron p-4 flex items-center gap-3 text-left active:scale-[0.99] transition"
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  background: g.completed ? "oklch(0.72 0.20 55 / 0.18)" : "oklch(0.22 0.008 270)",
                  color: g.completed ? "var(--color-ember)" : "var(--color-iron)",
                }}
              >
                <Icon size={18} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <div
                    className="text-display"
                    style={{ textDecoration: g.completed ? "line-through" : "none", opacity: g.completed ? 0.55 : 1 }}
                  >
                    {g.title}
                  </div>
                  {g.critical && (
                    <span
                      className="text-stencil text-[9px] px-1.5 py-0.5 rounded"
                      style={{ background: "oklch(0.62 0.22 25 / 0.18)", color: "oklch(0.78 0.2 30)" }}
                    >
                      Crit
                    </span>
                  )}
                </div>
                <div className="text-xs text-muted-foreground">{g.target} · {g.weight} pts</div>
              </div>
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 border-2"
                style={{
                  borderColor: g.completed ? "var(--color-ember)" : "oklch(0.35 0.01 270)",
                  background: g.completed ? "var(--color-ember)" : "transparent",
                  color: g.completed ? "oklch(0.13 0.005 270)" : "transparent",
                }}
              >
                {g.completed && <Check size={16} strokeWidth={3} />}
              </div>
            </button>
          );
        })}
      </div>

      {/* daily check-in */}
      <button
        onClick={() => {
          // mark all completed for demo; in prod this would open a flow
          setState((s) => ({
            ...s,
            scoreHistory: s.scoreHistory.map((h, i, a) =>
              i === a.length - 1 ? { ...h, score: computeScore(s.goals) } : h
            ),
          }));
        }}
        className="mt-6 w-full flex items-center justify-between rounded-2xl px-6 py-5 ember-glow"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
        }}
      >
        <span className="text-stencil text-sm">Complete Daily Check-In</span>
        <ArrowRight size={20} strokeWidth={2.5} />
      </button>

      <div className="mt-3 text-center text-mono text-[10px] text-muted-foreground">
        {score}/{possible} pts logged today
      </div>
    </div>
  );
}
