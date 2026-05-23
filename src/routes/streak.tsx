import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { useApp, computeScore, streakHeld } from "../lib/store";
import { shareStreakCard } from "../lib/shareCard";
import { Flame, Trophy, Lock, Check, Share2, AlertTriangle } from "lucide-react";
import { AuthGate } from "../components/AuthGate";

export const Route = createFileRoute("/streak")({
  head: () => ({
    meta: [{ title: "Streak — IRONCLAD" }, { name: "description", content: "Hold the line. Track your streak and milestones." }],
  }),
  component: () => (
    <AuthGate>
      <Streak />
    </AuthGate>
  ),
});

const milestones = [3, 7, 14, 30, 60, 100];

function Streak() {
  const { state } = useApp();
  const [sharing, setSharing] = useState(false);
  if (!state.onboarded) return <Navigate to="/" />;

  const onShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const result = await shareStreakCard({
        streak: state.currentStreak,
        bestStreak: state.bestStreak,
        mission: state.mission,
        name: state.name,
      });
      toast(result === "shared" ? "Shared." : "Card downloaded.", {
        icon: <Share2 size={16} color="var(--color-ember)" />,
      });
    } catch (e) {
      console.error(e);
      toast.error("Share failed. Try again.");
    } finally {
      setSharing(false);
    }
  };

  const score = computeScore(state.goals);
  const holds = streakHeld(state.goals, state.threshold);
  const next = milestones.find((m) => m > state.currentStreak) ?? 365;
  const prev = [...milestones].reverse().find((m) => m <= state.currentStreak) ?? 0;
  const progress = ((state.currentStreak - prev) / (next - prev)) * 100;

  const missingCriticals = state.goals.filter((g) => g.critical && !g.completed);
  const pointsShort = Math.max(0, state.threshold - score);

  return (
    <div className="px-5 pt-8">
      <div className="text-stencil text-[10px] text-muted-foreground">Continuity</div>
      <h1 className="text-display text-3xl mt-0.5">Streak</h1>

      {/* hero streak */}
      <div
        className="mt-6 rounded-2xl p-6 relative overflow-hidden text-center"
        style={{
          background: "linear-gradient(160deg, oklch(0.24 0.05 50) 0%, oklch(0.15 0.008 270) 70%)",
          border: "1px solid oklch(0.35 0.06 50)",
        }}
      >
        <div
          className="absolute -top-10 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full opacity-30"
          style={{ background: "radial-gradient(circle, oklch(0.72 0.20 55), transparent 70%)" }}
        />
        <Flame size={32} className="mx-auto" style={{ color: "var(--color-ember)" }} />
        <div className="text-display text-7xl tabular-nums mt-2">
          {state.currentStreak}
        </div>
        <div className="text-stencil text-xs text-muted-foreground -mt-1">Day Streak</div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl p-3" style={{ background: "oklch(0.18 0.008 270 / 0.6)" }}>
            <div className="flex items-center justify-center gap-1.5 text-stencil text-[10px] text-muted-foreground">
              <Trophy size={11} /> Best
            </div>
            <div className="text-display text-2xl tabular-nums mt-1">{state.bestStreak}d</div>
          </div>
          <div className="rounded-xl p-3" style={{ background: "oklch(0.18 0.008 270 / 0.6)" }}>
            <div className="text-stencil text-[10px] text-muted-foreground">Next</div>
            <div className="text-display text-2xl tabular-nums mt-1">{next}d</div>
          </div>
        </div>

        {/* progress to next milestone */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-mono text-[10px] text-muted-foreground">
            <span>{prev}d</span>
            <span>{next - state.currentStreak} days to go</span>
            <span>{next}d</span>
          </div>
          <div className="mt-1.5 h-2 rounded-full overflow-hidden" style={{ background: "oklch(0.22 0.008 270)" }}>
            <div
              className="h-full rounded-full"
              style={{
                width: `${progress}%`,
                background: "linear-gradient(90deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              }}
            />
          </div>
        </div>
      </div>

      {/* status — stronger language at risk */}
      <div
        className="mt-5 rounded-2xl p-5"
        style={{
          background: holds
            ? "linear-gradient(180deg, oklch(0.25 0.08 150 / 0.4), oklch(0.17 0.006 270))"
            : "linear-gradient(180deg, oklch(0.30 0.15 25 / 0.45), oklch(0.17 0.006 270))",
          border: `1px solid ${holds ? "oklch(0.45 0.12 150 / 0.5)" : "oklch(0.58 0.24 25 / 0.6)"}`,
          boxShadow: holds ? undefined : "0 0 24px -10px oklch(0.58 0.24 25 / 0.55)",
        }}
      >
        <div className="flex items-center gap-2">
          {!holds && <AlertTriangle size={14} style={{ color: "oklch(0.85 0.18 30)" }} />}
          <div
            className="text-stencil text-[10px]"
            style={{ color: holds ? "var(--color-success)" : "oklch(0.85 0.18 30)" }}
          >
            {holds ? "Streak Secured" : "Your Streak Is About To Break"}
          </div>
        </div>
        <div className="text-display text-lg mt-1.5 leading-snug">
          {holds
            ? "Streak secured. Maintain the standard."
            : `${pointsShort > 0 ? `${pointsShort} points short` : "On points"}${
                missingCriticals.length
                  ? ` · ${missingCriticals.length} critical task${missingCriticals.length > 1 ? "s" : ""} open`
                  : ""
              }. One more miss and it's gone.`}
        </div>
        {!holds && (
          <div className="mt-3 text-xs text-muted-foreground">
            To maintain: score ≥ <span className="text-foreground">{state.threshold}</span> AND complete all critical goals.
          </div>
        )}
      </div>

      {/* viral share card */}
      <div
        className="mt-5 rounded-2xl p-5 text-center relative overflow-hidden"
        style={{
          background:
            "linear-gradient(160deg, oklch(0.13 0.008 270) 0%, oklch(0.09 0.005 270) 100%)",
          border: "1px solid oklch(0.30 0.05 50)",
        }}
      >
        <div
          className="absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-56 rounded-full opacity-25 pointer-events-none"
          style={{ background: "radial-gradient(circle, oklch(0.72 0.20 55), transparent 70%)" }}
        />
        <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          IRONCLAD · Operator Report
        </div>
        <div className="text-display text-6xl tabular-nums mt-3 leading-none">
          {state.currentStreak}
        </div>
        <div className="text-stencil text-[10px] text-muted-foreground mt-1">DAYS · NO EXCUSES</div>
        <div
          className="mx-auto mt-3 h-px w-16"
          style={{ background: "oklch(0.72 0.20 55 / 0.6)" }}
        />
        <div className="mt-3 text-base italic text-foreground/80 leading-snug px-2">
          "{(state.mission || "No one's coming. It was always you.").slice(0, 90)}"
        </div>
        <button
          onClick={onShare}
          disabled={sharing}
          className="mt-5 w-full flex items-center justify-center gap-2 rounded-xl py-3 active:scale-[0.99] transition disabled:opacity-60"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
            boxShadow: "0 0 24px -8px oklch(0.72 0.20 55 / 0.7)",
          }}
        >
          <Share2 size={18} strokeWidth={2.75} />
          <span className="text-stencil text-sm tracking-[0.18em]">
            {sharing ? "PREPARING…" : holds ? "SHARE MY STREAK" : "PROTECT THE STREAK"}
          </span>
        </button>
      </div>

      {/* milestone badges */}
      <div className="mt-6 text-stencil text-xs">Milestones</div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {milestones.map((m) => {
          const earned = state.bestStreak >= m;
          const current = state.currentStreak >= m;
          return (
            <div
              key={m}
              className="card-iron p-4 text-center relative overflow-hidden"
              style={{
                opacity: earned ? 1 : 0.55,
                borderColor: current ? "var(--color-ember)" : undefined,
                boxShadow: current ? "0 0 0 1px var(--color-ember)" : undefined,
              }}
            >
              <div
                className="w-11 h-11 mx-auto rounded-full flex items-center justify-center"
                style={{
                  background: earned
                    ? "linear-gradient(135deg, oklch(0.78 0.18 55), oklch(0.50 0.22 30))"
                    : "oklch(0.22 0.008 270)",
                  color: earned ? "oklch(0.13 0.005 270)" : "var(--color-muted-foreground)",
                }}
              >
                {earned ? <Check size={18} strokeWidth={3} /> : <Lock size={14} />}
              </div>
              <div className="text-display text-xl tabular-nums mt-2">{m}d</div>
              <div className="text-stencil text-[9px] text-muted-foreground">
                {m <= 7 ? "Initiate" : m <= 30 ? "Operator" : m <= 60 ? "Veteran" : "Ironclad"}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 mb-4 text-center text-mono text-[10px] text-muted-foreground">
        "No one's coming. It was always you."
      </div>
    </div>
  );
}
