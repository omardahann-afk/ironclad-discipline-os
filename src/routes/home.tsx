import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";
import {
  ArrowRight,
  Dumbbell,
  Flame,
  MessageSquare,
  Settings,
  Trophy,
  UtensilsCrossed,
} from "lucide-react";
import { useApp, todayStr } from "../lib/store";
import { AuthGate } from "../components/AuthGate";
import {
  computeDailyScore,
  decideNextMove,
  lastActionTimestamp,
  mealsToday,
  workoutLoggedToday,
} from "../lib/dailyScore";
import { getRecentActions, recordAction } from "../lib/actionLog";
import { buildDefaultSession, startLiveCoach } from "../lib/liveCoachLaunch";

export const Route = createFileRoute("/home")({
  head: () => ({
    meta: [
      { title: "Home — IRONCLAD" },
      { name: "description", content: "Your daily score and next move." },
    ],
  }),
  component: () => (
    <AuthGate>
      <Home />
    </AuthGate>
  ),
});

function Home() {
  const { state } = useApp();
  const nav = useNavigate();

  // Onboarding / lock-in gates — effect-based to avoid render loops.
  useEffect(() => {
    if (!state.onboarded) {
      nav({ to: "/" });
    } else if (state.lastLockInDate !== todayStr()) {
      nav({ to: "/lockin" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.onboarded, state.lastLockInDate]);

  // ---- Score derivation (memoised) ----
  const today = todayStr();
  const { score, status, nextMove, parts } = useMemo(() => {
    const actions = getRecentActions(25);
    const wToday = workoutLoggedToday(actions, today);
    const mToday = mealsToday(state.meals ?? [], today);
    const lastAt = lastActionTimestamp(actions);
    const breakdown = computeDailyScore({
      workoutToday: wToday,
      mealsToday: mToday,
      currentStreak: state.currentStreak,
      lastActionAt: lastAt,
    });
    const move = decideNextMove({
      workoutToday: wToday,
      mealsToday: mToday,
      lastActionAt: lastAt,
    });
    return {
      score: breakdown.total,
      status: breakdown.status,
      parts: breakdown.parts,
      nextMove: move,
    };
    // re-derive on every render so the score feels live as actions land.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.meals, state.currentStreak, today]);

  // Gate AFTER hooks so the hook order stays stable across renders.
  if (!state.onboarded || state.lastLockInDate !== today) return null;

  const statusColor =
    status === "ON TRACK"
      ? "oklch(0.74 0.16 150)"
      : status === "AT RISK"
        ? "oklch(0.72 0.20 55)"
        : "oklch(0.62 0.22 25)";

  // ---- Next Move handler — routes by real state, returns to Home after ----
  const onNextMove = () => {
    if (nextMove.route === "/livecoach") {
      const plan = buildDefaultSession(state.training);
      startLiveCoach(plan, 0);
      recordAction({
        type: "next_move_taken",
        label: nextMove.label,
        success: true,
        route: "/home",
      });
      nav({ to: "/livecoach" });
      return;
    }
    recordAction({
      type: "next_move_taken",
      label: nextMove.label,
      success: true,
      route: "/home",
    });
    nav({ to: nextMove.route });
  };

  const onAddMeal = () => nav({ to: "/food" });
  const onCoach = () => nav({ to: "/chat" });
  const onTrain = () => {
    const plan = buildDefaultSession(state.training);
    startLiveCoach(plan, 0);
    nav({ to: "/livecoach" });
  };

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Morning";
    if (h < 18) return "Afternoon";
    return "Evening";
  })();

  return (
    <div className="px-5 pt-8">
      {/* Header — minimal: greeting + Settings shortcut */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-stencil text-[10px] text-muted-foreground">
            {greeting}, Operator
          </div>
          <div className="text-display text-2xl mt-0.5">{state.name || "Operator"}</div>
        </div>
        <Link
          to="/settings"
          aria-label="Profile and settings"
          className="w-10 h-10 rounded-xl flex items-center justify-center active:scale-95 transition"
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          <Settings size={16} className="text-muted-foreground" />
        </Link>
      </div>

      {/* SCORE — the screen */}
      <div
        className="mt-7 rounded-3xl p-7 flex flex-col items-center text-center"
        style={{
          background:
            "linear-gradient(180deg, oklch(0.18 0.012 270) 0%, oklch(0.12 0.006 270) 100%)",
          border: `1px solid ${statusColor.replace(")", " / 0.4)")}`,
          boxShadow: `0 20px 60px -30px ${statusColor.replace(")", " / 0.5)")}`,
        }}
      >
        <div className="text-stencil text-[10px] tracking-[0.25em] text-muted-foreground">
          TODAY
        </div>
        <div
          className="text-display tabular-nums leading-none mt-2"
          style={{ fontSize: "104px", color: statusColor }}
        >
          {score}
        </div>
        <div className="text-stencil text-[10px] tracking-[0.25em] text-muted-foreground -mt-1">
          / 100
        </div>

        <div
          className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-stencil text-[11px]"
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

        {/* streak chip */}
        <div className="mt-4 grid grid-cols-2 gap-3 w-full">
          <div
            className="rounded-xl p-3"
            style={{ background: "oklch(0.21 0.008 270)" }}
          >
            <div className="flex items-center gap-1.5 text-stencil text-[10px] text-muted-foreground">
              <Flame size={12} style={{ color: "var(--color-ember)" }} /> Current
            </div>
            <div className="text-display text-2xl tabular-nums mt-1">
              {state.currentStreak}
              <span className="text-sm text-muted-foreground"> d</span>
            </div>
          </div>
          <div
            className="rounded-xl p-3"
            style={{ background: "oklch(0.21 0.008 270)" }}
          >
            <div className="flex items-center gap-1.5 text-stencil text-[10px] text-muted-foreground">
              <Trophy size={12} /> Best
            </div>
            <div className="text-display text-2xl tabular-nums mt-1">
              {state.bestStreak}
              <span className="text-sm text-muted-foreground"> d</span>
            </div>
          </div>
        </div>
      </div>

      {/* NEXT MOVE — the only big button */}
      <button
        onClick={onNextMove}
        className="mt-5 w-full rounded-2xl p-5 active:scale-[0.99] transition text-left ember-glow"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
        }}
      >
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-stencil text-[10px] tracking-[0.25em] opacity-80">
              NEXT MOVE
            </div>
            <div className="text-display text-2xl mt-1 leading-tight">
              {nextMove.label}
            </div>
            <div className="text-mono text-[11px] opacity-75 mt-1 truncate">
              {nextMove.reason}
            </div>
          </div>
          <ArrowRight size={28} strokeWidth={2.75} className="shrink-0 ml-2" />
        </div>
      </button>

      {/* Three quick-actions */}
      <div className="mt-3 grid grid-cols-3 gap-2.5">
        <QuickAction
          icon={Dumbbell}
          label="Workout"
          onClick={onTrain}
        />
        <QuickAction
          icon={UtensilsCrossed}
          label="Add Meal"
          onClick={onAddMeal}
        />
        <QuickAction
          icon={MessageSquare}
          label="Coach"
          onClick={onCoach}
        />
      </div>

      {/* Compact breakdown — small, scannable */}
      <div className="mt-6 text-stencil text-[10px] tracking-[0.25em] text-muted-foreground">
        BREAKDOWN
      </div>
      <div
        className="mt-2 rounded-2xl p-4 space-y-1.5"
        style={{
          background: "oklch(0.16 0.006 270)",
          border: "1px solid oklch(0.27 0.008 270)",
        }}
      >
        {parts.map((p) => (
          <div
            key={p.label}
            className="flex items-center justify-between text-mono text-[11px]"
            style={{ opacity: p.earned ? 1 : 0.45 }}
          >
            <span className="text-foreground/85">{p.label}</span>
            <span
              className="tabular-nums"
              style={{
                color:
                  p.value > 0
                    ? "var(--color-ember)"
                    : p.value < 0
                      ? "oklch(0.78 0.20 30)"
                      : "var(--color-muted-foreground)",
              }}
            >
              {p.value > 0 ? `+${p.value}` : p.value}
            </span>
          </div>
        ))}
      </div>

      {/* dev affordance: nothing else. The screen ends here. */}
      <div className="h-6" />
    </div>
  );
}

function QuickAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: typeof Dumbbell;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="rounded-2xl p-4 flex flex-col items-center gap-2 active:scale-[0.97] transition"
      style={{
        background: "oklch(0.18 0.008 270)",
        border: "1px solid oklch(0.30 0.01 270)",
      }}
    >
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center"
        style={{
          background: "oklch(0.22 0.04 50)",
          color: "var(--color-ember)",
        }}
      >
        <Icon size={18} />
      </div>
      <span className="text-stencil text-[10px] tracking-[0.18em]">{label}</span>
    </button>
  );
}

// silence the unused import warning if toast usage is removed in future
void toast;
