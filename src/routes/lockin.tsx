import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Flame } from "lucide-react";
import { useApp, todayStr, yesterdayStr, dayCount } from "../lib/store";
import { AuthGate } from "../components/AuthGate";
import { recordAction } from "../lib/actionLog";

export const Route = createFileRoute("/lockin")({
  head: () => ({
    meta: [
      { title: "Lock In — IRONCLAD" },
      { name: "description", content: "One tap. Hold the line." },
    ],
  }),
  component: () => (
    <AuthGate>
      <LockIn />
    </AuthGate>
  ),
});

const LINES = ["Hold the line.", "Protect the standard.", "No one's coming.", "Execute."];

function LockIn() {
  const { state, setState } = useApp();
  const navigate = useNavigate();
  const [mounted, setMounted] = useState(false);

  const day = useMemo(() => dayCount(state.startDate), [state.startDate]);
  const tagline = useMemo(() => LINES[day % LINES.length], [day]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const onboarded = state.onboarded;
  const alreadyLocked = state.lastLockInDate === todayStr();

  // Effect-based redirect — see /index.tsx note about render loops.
  useEffect(() => {
    if (!onboarded) navigate({ to: "/", replace: true });
    else if (alreadyLocked) navigate({ to: "/home", replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboarded, alreadyLocked]);

  if (!onboarded || alreadyLocked) return null;

  const lockIn = () => {
    setState((s) => {
      const isConsecutive = s.lastLockInDate === yesterdayStr();
      const newStreak = isConsecutive ? s.currentStreak + 1 : 1;
      return {
        ...s,
        lastLockInDate: todayStr(),
        currentStreak: newStreak,
        bestStreak: Math.max(s.bestStreak, newStreak),
      };
    });
    recordAction({
      type: "secured_day",
      label: "Day secured",
      success: true,
      route: "/lockin",
    });
    // Navigate immediately so the user lands on Home in one tap.
    navigate({ to: "/home", replace: true });
  };

  return (
    <div className="min-h-dvh flex flex-col px-6 py-10 relative overflow-hidden">
      {/* ambient backdrop */}
      <div
        className="absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(800px 500px at 50% 10%, oklch(0.72 0.20 55 / 0.18), transparent 70%), linear-gradient(180deg, oklch(0.10 0.005 270), oklch(0.08 0.004 270))",
        }}
      />

      {/* top: day stamp */}
      <div
        className={`flex items-center justify-between transition-opacity duration-200 ${
          mounted ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="text-stencil text-[10px] text-muted-foreground">
          {new Date().toLocaleDateString("en-US", {
            weekday: "long",
            month: "short",
            day: "numeric",
          })}
        </div>
        <div
          className="flex items-center gap-1.5 text-stencil text-[10px]"
          style={{ color: "var(--color-ember)" }}
        >
          <Flame size={11} /> {state.currentStreak}d
        </div>
      </div>

      {/* center stack */}
      <div className="flex-1 flex flex-col justify-center">
        <div
          className="text-stencil text-xs"
          style={{ color: "var(--color-ember)" }}
        >
          Daily Lock-In
        </div>

        <div className="text-display text-[88px] leading-none tabular-nums mt-3">
          Day <span style={{ color: "var(--color-ember)" }}>{day}</span>
        </div>

        <div className="mt-4 text-display text-3xl leading-tight">{tagline}</div>

        {state.mission && (
          <div
            className="mt-8 pl-4"
            style={{ borderLeft: "2px solid var(--color-ember)" }}
          >
            <div className="text-stencil text-[10px] text-muted-foreground">Mission</div>
            <div className="text-base text-foreground/90 mt-1.5 leading-snug italic">
              "{state.mission}"
            </div>
          </div>
        )}
      </div>

      {/* one-tap lock-in */}
      <button
        onClick={lockIn}
        className="mt-6 w-full flex items-center justify-between rounded-2xl px-6 py-5 ember-glow transition-transform duration-75 active:scale-[0.97]"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
        }}
      >
        <span className="text-stencil text-base tracking-[0.2em]">LOCK IN</span>
        <ArrowRight size={22} strokeWidth={2.5} />
      </button>
    </div>
  );
}
