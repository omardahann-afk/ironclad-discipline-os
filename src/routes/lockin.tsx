import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useApp, computeScore, streakHeld, todayStr, dayCount } from "../lib/store";
import { useEffect, useState, useMemo } from "react";
import { Flame, ArrowRight } from "lucide-react";
import { AuthGate } from "../components/AuthGate";
import { recordAction } from "../lib/actionLog";

export const Route = createFileRoute("/lockin")({
  head: () => ({
    meta: [{ title: "Lock In — IRONCLAD" }, { name: "description", content: "Daily lock-in. Hold the line." }],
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
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  const day = useMemo(() => dayCount(state.startDate), [state.startDate]);
  const tagline = useMemo(() => LINES[day % LINES.length], [day]);

  // Yesterday's snapshot is approximated by current goals state — in the mock app
  // there's no separate yesterday log, so we use the live score as the reference.
  const yScore = computeScore(state.goals);
  const held = streakHeld(state.goals, state.threshold);
  const missedCriticals = state.goals.filter((g) => g.critical && !g.completed).map((g) => g.title);
  const missedYesterday = state.goals.filter((g) => !g.completed).map((g) => g.title);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!state.onboarded) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/lockin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tone: state.tone,
            name: state.name,
            mission: state.mission,
            dayCount: day,
            currentStreak: state.currentStreak,
            bestStreak: state.bestStreak,
            yesterdayScore: yScore,
            threshold: state.threshold,
            streakHeld: held,
            missedYesterday: missedYesterday.slice(0, 6),
            missedCriticals: missedCriticals.slice(0, 6),
          }),
        });
        const data = (await res.json()) as { message?: string };
        if (!cancelled) setAiMessage(data.message || "Hold the line.");
      } catch {
        if (!cancelled) setAiMessage(held ? "You held. Do it again." : "You slipped. Recover now.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const navigate = useNavigate();
  const onboarded = state.onboarded;
  const alreadyLocked = state.lastLockInDate === todayStr();

  // Imperative redirect — rendering <Navigate> on every render triggers a
  // router commit loop ("Maximum update depth exceeded"). Also exclude
  // `navigate` from deps: TanStack's useNavigate can return a fresh
  // reference per commit, which causes its own loop.
  useEffect(() => {
    if (!onboarded) navigate({ to: "/", replace: true });
    else if (alreadyLocked) navigate({ to: "/home", replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onboarded, alreadyLocked]);

  if (!onboarded || alreadyLocked) return null;

  const lockIn = () => {
    setState((s) => ({ ...s, lastLockInDate: todayStr() }));
    recordAction({
      type: "secured_day",
      label: "Day secured (lock-in)",
      success: true,
      route: "/lockin",
    });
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
      <div
        className="absolute inset-0 -z-10 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, transparent 0 2px, oklch(1 0 0 / 0.6) 2px 3px)",
        }}
      />

      {/* top: day stamp */}
      <div
        className={`flex items-center justify-between transition-all duration-700 ${
          mounted ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2"
        }`}
      >
        <div className="text-stencil text-[10px] text-muted-foreground">
          {new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
        </div>
        <div className="flex items-center gap-1.5 text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          <Flame size={11} /> {state.currentStreak}d streak
        </div>
      </div>

      {/* center stack */}
      <div className="flex-1 flex flex-col justify-center">
        <div
          className={`text-stencil text-xs transition-all duration-700 delay-100 ${
            mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
          }`}
          style={{ color: "var(--color-ember)" }}
        >
          Daily Lock-In
        </div>

        <div
          className={`text-display text-[88px] leading-none tabular-nums mt-3 transition-all duration-1000 delay-200 ${
            mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
          }`}
        >
          Day <span style={{ color: "var(--color-ember)" }}>{day}</span>
        </div>

        <div
          className={`mt-4 text-display text-3xl leading-tight transition-all duration-1000 delay-300 ${
            mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
          }`}
        >
          {tagline}
        </div>

        {/* mission */}
        {state.mission && (
          <div
            className={`mt-8 pl-4 transition-all duration-1000 delay-500 ${
              mounted ? "opacity-100" : "opacity-0"
            }`}
            style={{ borderLeft: "2px solid var(--color-ember)" }}
          >
            <div className="text-stencil text-[10px] text-muted-foreground">Your Mission</div>
            <div className="text-base text-foreground/90 mt-1.5 leading-snug italic">
              "{state.mission}"
            </div>
          </div>
        )}

        {/* AI brief */}
        <div
          className={`mt-8 rounded-2xl p-5 transition-all duration-1000 delay-700 ${
            mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
          }`}
          style={{
            background:
              "linear-gradient(135deg, oklch(0.20 0.03 50 / 0.6) 0%, oklch(0.15 0.008 270 / 0.6) 100%)",
            border: "1px solid oklch(0.30 0.04 50 / 0.6)",
          }}
        >
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            IRONCLAD Brief
          </div>
          <div className="mt-2 min-h-[44px] flex items-center">
            {loading ? (
              <div className="flex gap-1.5 items-center">
                <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "var(--color-ember)" }} />
                <span className="w-1.5 h-1.5 rounded-full animate-pulse [animation-delay:150ms]" style={{ background: "var(--color-ember)" }} />
                <span className="w-1.5 h-1.5 rounded-full animate-pulse [animation-delay:300ms]" style={{ background: "var(--color-ember)" }} />
              </div>
            ) : (
              <div className="text-display text-lg leading-snug">{aiMessage}</div>
            )}
          </div>
          {!loading && day > 1 && (
            <div className="mt-3 text-stencil text-[10px] text-muted-foreground">
              {held ? "Streak protected" : "Streak at risk"}
            </div>
          )}
        </div>
      </div>

      {/* lock-in button */}
      <button
        onClick={lockIn}
        className={`mt-6 w-full flex items-center justify-between rounded-2xl px-6 py-5 ember-glow transition-all duration-1000 delay-900 active:scale-[0.99] ${
          mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
        }`}
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
        }}
      >
        <span className="text-stencil text-base tracking-[0.2em]">LOCK IN</span>
        <ArrowRight size={22} strokeWidth={2.5} />
      </button>

      <div className="mt-3 text-center text-mono text-[10px] text-muted-foreground">
        Once per day. Then execute.
      </div>
    </div>
  );
}
