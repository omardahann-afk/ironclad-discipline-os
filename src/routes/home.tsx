import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useApp, computeScore, totalPossible, streakHeld, todayStr, nextMove } from "../lib/store";
import { ScoreRing } from "../components/ScoreRing";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "../components/ui/sheet";
import { Flame, Trophy, ArrowRight, MessageSquare, Check, Zap, ShieldCheck, AlertTriangle, X as XIcon, Mic } from "lucide-react";
import * as Lucide from "lucide-react";
import { AuthGate } from "../components/AuthGate";
import { NutritionWidget } from "../components/NutritionWidget";
import { LiveCoachCard } from "../components/LiveCoachCard";
import { ShareTriggerBanner } from "../components/ShareTriggerBanner";
import { InterruptionEngine } from "../components/InterruptionEngine";
import { EscalationBadge } from "../components/EscalationBadge";
import { Walkthrough } from "../components/Walkthrough";
import { FirstActionTrigger } from "../components/FirstActionTrigger";
import { AutoWalkthrough } from "../components/tutorial/AutoWalkthrough";
import { FeatureIntroSheet } from "../components/tutorial/FeatureIntroSheet";
import { useAutoWalkthrough, useFeatureTip } from "../hooks/useTutorial";
import { hasSeenHint, markHintSeen } from "../lib/liveCoachLaunch";
import {
  hasSeenWalkthrough,
  hasSeenFirstAction,
  primeUid,
} from "../lib/onboardingState";
import { intensityLine, dailySeed } from "../lib/ironcladVoice";
import { recordAction } from "../lib/actionLog";
import { clearEscalation } from "../lib/escalation";
import { rewardForGoalCompletion } from "../lib/rewards";

export const Route = createFileRoute("/home")({
  head: () => ({
    meta: [{ title: "Home — IRONCLAD" }, { name: "description", content: "Your daily discipline dashboard." }],
  }),
  component: () => (
    <AuthGate>
      <Home />
    </AuthGate>
  ),
});

function Home() {
  const { state, setState } = useApp();
  const nav = useNavigate();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showLiveHint, setShowLiveHint] = useState(false);
  const [showWalk, setShowWalk] = useState(false);
  const [showFirstAction, setShowFirstAction] = useState(false);

  // Auto-walkthrough only fires after the identity ritual + first-action
  // trigger have been cleared, so it never collides with onboarding.
  const identityRitualDone =
    hasSeenWalkthrough() && hasSeenFirstAction() && !showWalk && !showFirstAction;
  const autoWalk = useAutoWalkthrough({ enabled: identityRitualDone });

  const scoreTip = useFeatureTip("score");
  const aiTip = useFeatureTip("aiCoach");

  useEffect(() => {
    if (!hasSeenHint()) setShowLiveHint(true);
    // Defer walkthrough decision until uid is primed so it's per-user.
    primeUid().then(() => {
      if (!hasSeenWalkthrough()) {
        // Slight delay so the page has settled before we measure targets.
        setTimeout(() => setShowWalk(true), 350);
      } else if (!hasSeenFirstAction()) {
        setShowFirstAction(true);
      }
    });
  }, []);
  // Render-time <Navigate> components re-trigger router commits on every
  // render, which crashes with "Maximum update depth exceeded". Use an
  // effect-based redirect instead. Exclude `nav` from deps — TanStack's
  // useNavigate can return a fresh reference per commit, which would loop.
  useEffect(() => {
    if (!state.onboarded) {
      nav({ to: "/" });
    } else if (state.lastLockInDate !== todayStr()) {
      nav({ to: "/lockin" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.onboarded, state.lastLockInDate]);
  if (!state.onboarded || state.lastLockInDate !== todayStr()) return null;

  const score = computeScore(state.goals);
  const possible = totalPossible(state.goals);
  const holds = streakHeld(state.goals, state.threshold);
  const next = nextMove(state.goals);
  const missedCriticals = state.goals.filter((g) => g.critical && !g.completed);

  // Status: FAILING when score is far below threshold AND a critical is open.
  // OFF TRACK when criticals open or below threshold (less severe).
  // AT RISK when slightly below threshold. ON TRACK otherwise.
  const status: "FAILING" | "OFF TRACK" | "AT RISK" | "ON TRACK" = (() => {
    if (missedCriticals.length > 0 && score < state.threshold * 0.4) return "FAILING";
    if (missedCriticals.length > 0 && score < state.threshold * 0.75) return "OFF TRACK";
    if (missedCriticals.length > 0 || score < state.threshold) return "AT RISK";
    return "ON TRACK";
  })();
  const statusColor =
    status === "FAILING"
      ? "oklch(0.58 0.24 25)" // deep red
      : status === "OFF TRACK"
        ? "oklch(0.65 0.22 35)" // red-orange
        : status === "AT RISK"
          ? "oklch(0.72 0.20 55)" // ember
          : "oklch(0.74 0.16 150)"; // success green

  const toggle = (id: string) =>
    setState((s) => {
      const target = s.goals.find((g) => g.id === id);
      const wasCompleted = !!target?.completed;
      const goals = s.goals.map((g) => (g.id === id ? { ...g, completed: !g.completed } : g));
      // Reward spike — only when going from open → completed.
      if (target && !wasCompleted) {
        // Detect state-shift bonuses: did this completion clear the
        // threshold or save the streak?
        const prevScore = computeScore(s.goals);
        const newScore = computeScore(goals);
        const thresholdJustCleared = prevScore < s.threshold && newScore >= s.threshold;
        const prevHeld = streakHeld(s.goals, s.threshold);
        const newHeld = streakHeld(goals, s.threshold);
        const streakJustSaved = !prevHeld && newHeld;

        const line = rewardForGoalCompletion({
          title: target.title,
          critical: target.critical,
          thresholdJustCleared,
          streakJustSaved,
        });
        toast.success(line, {
          description: `+${target.weight} pts · ${target.title} secured`,
          duration: 2600,
        });
        recordAction({
          type: "goal_completed",
          label: `Closed ${target.title} (+${target.weight})`,
          success: true,
          details: { goalId: target.id, weight: target.weight, critical: target.critical },
        });
        clearEscalation();
      }
      return { ...s, goals };
    });

  const completeNextMove = (id: string) => {
    toggle(id);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ironclad:tutorial-next-move-complete"));
    }
  };

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Morning";
    if (h < 18) return "Afternoon";
    return "Evening";
  })();

  return (
    <div data-tutorial="home-control-center" className="px-5 pt-8">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-stencil text-[10px] text-muted-foreground">
            {greeting}, Operator
          </div>
          <div className="text-display text-2xl mt-0.5">{state.name || "Operator"}</div>
        </div>
        <button
          data-tutorial="home-ai-chat-top"
          onClick={() => aiTip.guard(() => nav({ to: "/chat" }))}
          className="relative flex items-center gap-2 card-iron pl-2.5 pr-3 py-2 rounded-xl active:scale-95 transition ember-glow"
          style={{
            borderColor: "oklch(0.55 0.18 50 / 0.55)",
            background:
              "linear-gradient(135deg, oklch(0.22 0.04 50) 0%, oklch(0.16 0.01 270) 70%)",
          }}
          aria-label="Open AI Coach — build a plan and train live"
        >
          <span
            className="absolute -top-1 -right-1 w-2 h-2 rounded-full pulse"
            style={{ background: "var(--color-ember)", boxShadow: "0 0 8px var(--color-ember)" }}
            aria-hidden
          />
          <MessageSquare size={16} style={{ color: "var(--color-ember)" }} />
          <span className="text-stencil text-[10px] tracking-[0.18em]">AI COACH</span>
        </button>
      </div>

      {/* warning banner — shown when streak is in real danger */}
      {(status === "FAILING" || status === "OFF TRACK") && (
        <div
          className="mt-5 rounded-2xl p-4 flex items-center gap-3 animate-fade-in"
          style={{
            background:
              "linear-gradient(135deg, oklch(0.32 0.18 25 / 0.55) 0%, oklch(0.18 0.02 25 / 0.85) 100%)",
            border: "1px solid oklch(0.58 0.24 25 / 0.6)",
            boxShadow: "0 0 24px -8px oklch(0.58 0.24 25 / 0.6)",
          }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 pulse"
            style={{ background: "oklch(0.58 0.24 25 / 0.25)", color: "oklch(0.85 0.18 30)" }}
          >
            <AlertTriangle size={20} strokeWidth={2.5} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-stencil text-[10px]" style={{ color: "oklch(0.85 0.18 30)" }}>
              {status === "FAILING" ? "Streak Failing" : "Streak Exposed"}
            </div>
            <div className="text-display text-base mt-0.5 leading-tight">
              You are about to lose your streak.
            </div>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => scoreTip.guard(() => {})}
        data-tour="score"
        data-tutorial="home-score"
        className="mt-6 card-iron p-6 flex flex-col items-center w-full text-left"
      >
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
      </button>

      {/* AI card */}
      <button
        type="button"
        onClick={() => aiTip.guard(() => nav({ to: "/chat" }))}
        data-tutorial="home-coach"
        className="block mt-4 w-full text-left active:scale-[0.995] transition"
      >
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
            {intensityLine({
              score,
              threshold: state.threshold,
              missedCriticals: missedCriticals.length,
              seed: dailySeed(),
            })}
          </div>
          <div className="text-mono text-[11px] text-muted-foreground mt-1">
            {holds
              ? `Score ${score}/100 · operating as IRONCLAD`
              : `${state.threshold - score} pts to threshold · operate, don't hesitate`}
          </div>
          <div className="mt-3 flex items-center gap-2 text-stencil text-[10px] text-muted-foreground">
            Tap to talk <ArrowRight size={12} />
          </div>
        </div>
      </button>

      {/* Viral share trigger — pops on threshold cross / 90+ / streak milestones */}
      {/* Contextual interruption — single nudge based on live state. */}
      <div className="mt-4">
        <InterruptionEngine />
      </div>

      {/* Viral share trigger — pops on threshold cross / 90+ / streak milestones */}
      <ShareTriggerBanner />

      {/* Live Coach — flagship feature card */}
      <div className="mt-4">
        <LiveCoachCard variant="hero" />
        {showLiveHint && (
          <div
            className="mt-2 flex items-start gap-2 rounded-xl px-3 py-2 animate-fade-in"
            style={{
              background: "oklch(0.18 0.008 270 / 0.7)",
              border: "1px dashed oklch(0.55 0.18 40 / 0.5)",
            }}
          >
            <Mic size={12} className="mt-0.5 shrink-0" style={{ color: "var(--color-ember)" }} />
            <div className="flex-1 text-mono text-[10px] text-muted-foreground leading-relaxed">
              New: Live Coach talks you through every set in real time.
            </div>
            <button
              onClick={() => {
                markHintSeen();
                setShowLiveHint(false);
              }}
              aria-label="Dismiss"
              className="shrink-0 -mr-1 -mt-0.5 p-1 text-muted-foreground active:scale-95"
            >
              <XIcon size={12} />
            </button>
          </div>
        )}
      </div>

      {/* Nutrition widget */}
      <div className="mt-4">
        <NutritionWidget />
      </div>

      {/* Next Move — sticky, dominant. Sits under score/AI, hovers above goals. */}
      <div data-tour="next-move" data-tutorial="home-next-move" className="sticky top-2 z-30 mt-4 -mx-1 px-1">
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
              <div className="flex items-center gap-1.5 shrink-0">
                <EscalationBadge taskId={next.id} size="xs" />
                <div
                  className="text-mono text-[11px] px-2 py-0.5 rounded"
                  style={{ background: "oklch(0.22 0.008 270)", color: "var(--color-iron)" }}
                >
                  +{next.weight} pts
                </div>
              </div>
            </div>

            <div className="mt-2 text-display text-xl leading-tight truncate">{next.title}</div>
            <div className="text-xs text-muted-foreground mt-0.5 truncate">{next.target}</div>

            <button
              data-tutorial="home-next-move-action"
              onClick={() => completeNextMove(next.id)}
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
        {state.goals.length === 0 && (
          <Link
            to="/goals"
            className="block w-full card-iron p-6 text-center"
            style={{ borderStyle: "dashed", borderColor: "oklch(0.32 0.04 50)" }}
          >
            <div className="text-display text-sm">No goals set</div>
            <div className="text-xs text-muted-foreground mt-1">
              Tap to add your first goal
            </div>
          </Link>
        )}
        {state.goals.slice(0, 4).map((g) => {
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
                  {!g.completed && next?.id === g.id && (
                    <EscalationBadge taskId={g.id} size="xs" />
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
        {state.goals.length > 4 && (
          <Link
            to="/goals"
            className="block w-full text-center text-stencil text-[11px] py-3 rounded-xl"
            style={{
              background: "oklch(0.18 0.008 270)",
              border: "1px solid oklch(0.28 0.01 270)",
              color: "var(--color-iron)",
            }}
          >
            View all {state.goals.length} goals →
          </Link>
        )}
      </div>

      {/* daily check-in trigger */}
      <button
        onClick={() => setSheetOpen(true)}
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

      {/* Check-in summary sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-3xl border-t p-0 max-h-[88vh] overflow-y-auto"
          style={{
            background: "linear-gradient(180deg, oklch(0.14 0.008 270) 0%, oklch(0.10 0.005 270) 100%)",
            borderColor: "oklch(0.30 0.01 270)",
          }}
        >
          <CheckInSheet
            onConfirm={() => {
              const finalScore = computeScore(state.goals);
              const secured = streakHeld(state.goals, state.threshold);
              const missedCrits = state.goals
                .filter((g) => g.critical && !g.completed)
                .map((g) => g.title);

              // Lock today's data into history + bump streak if secured
              setState((s) => ({
                ...s,
                scoreHistory: s.scoreHistory.map((h, i, a) =>
                  i === a.length - 1 ? { ...h, score: finalScore } : h
                ),
                currentStreak: secured ? s.currentStreak + 1 : 0,
                bestStreak: secured
                  ? Math.max(s.bestStreak, s.currentStreak + 1)
                  : s.bestStreak,
              }));
              setSheetOpen(false);

              // AI summary message
              if (secured) {
                toast(`Day locked at ${finalScore}/100. Streak secured.`, {
                  description: "Hold the standard tomorrow.",
                  icon: <ShieldCheck size={16} color="oklch(0.74 0.16 150)" />,
                });
              } else {
                const recovery = missedCrits[0]
                  ? `Recover: close ${missedCrits[0]} first thing tomorrow.`
                  : `Recover: hit threshold in the morning.`;
                toast(`Day locked at ${finalScore}/100. Streak broken.`, {
                  description: recovery,
                  icon: <AlertTriangle size={16} color="oklch(0.62 0.22 25)" />,
                });
              }
            }}
          />
        </SheetContent>
      </Sheet>

      {/* Walkthrough overlay (first signup only) */}
      {showWalk && (
        <Walkthrough
          onFinish={() => {
            setShowWalk(false);
            if (!hasSeenFirstAction()) setShowFirstAction(true);
          }}
        />
      )}

      {/* Auto first-action prompt — fires immediately after walkthrough */}
      {showFirstAction && (
        <FirstActionTrigger onDismiss={() => setShowFirstAction(false)} />
      )}

      {/* Auto Quick Walkthrough — fires on first Home entry after onboarding */}
      {autoWalk.show && <AutoWalkthrough onFinish={autoWalk.dismiss} />}

      {/* First-tap feature intros */}
      <FeatureIntroSheet
        open={scoreTip.tipOpen}
        featureKey="score"
        onClose={scoreTip.closeTip}
        onConfirm={scoreTip.confirmTip}
      />
      <FeatureIntroSheet
        open={aiTip.tipOpen}
        featureKey="aiCoach"
        onClose={aiTip.closeTip}
        onConfirm={aiTip.confirmTip}
      />
    </div>
  );
}

function CheckInSheet({ onConfirm }: { onConfirm: () => void }) {
  const { state } = useApp();
  const score = computeScore(state.goals);
  const possible = totalPossible(state.goals);
  const secured = streakHeld(state.goals, state.threshold);
  const criticals = state.goals.filter((g) => g.critical);
  const critsDone = criticals.filter((g) => g.completed);
  const critsMissed = criticals.filter((g) => !g.completed);

  return (
    <div className="px-6 pt-2 pb-8">
      {/* drag handle */}
      <div
        className="mx-auto mb-4 h-1 w-10 rounded-full"
        style={{ background: "oklch(0.35 0.01 270)" }}
      />
      <SheetHeader className="text-left">
        <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          Daily Check-In
        </div>
        <SheetTitle className="text-display text-2xl">Lock the day in.</SheetTitle>
      </SheetHeader>

      {/* score */}
      <div
        className="mt-5 rounded-2xl p-5 flex items-end justify-between"
        style={{
          background: "oklch(0.17 0.008 270)",
          border: "1px solid oklch(0.27 0.008 270)",
        }}
      >
        <div>
          <div className="text-stencil text-[10px] text-muted-foreground">Today's Score</div>
          <div className="text-display text-5xl tabular-nums mt-1">
            {score}
            <span className="text-lg text-muted-foreground">/{possible}</span>
          </div>
        </div>
        <div
          className="text-stencil text-[10px] px-2 py-1 rounded"
          style={{
            background: secured ? "oklch(0.74 0.16 150 / 0.18)" : "oklch(0.62 0.22 25 / 0.18)",
            color: secured ? "oklch(0.78 0.16 150)" : "oklch(0.78 0.20 30)",
          }}
        >
          {secured ? "STREAK SECURED" : "STREAK AT RISK"}
        </div>
      </div>

      {/* criticals breakdown */}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div
          className="rounded-xl p-3"
          style={{ background: "oklch(0.17 0.008 270)", border: "1px solid oklch(0.27 0.008 270)" }}
        >
          <div className="flex items-center gap-1.5 text-stencil text-[10px] text-muted-foreground">
            <Check size={12} style={{ color: "var(--color-success)" }} /> Criticals done
          </div>
          <div className="text-display text-2xl tabular-nums mt-1">
            {critsDone.length}
            <span className="text-sm text-muted-foreground">/{criticals.length}</span>
          </div>
        </div>
        <div
          className="rounded-xl p-3"
          style={{ background: "oklch(0.17 0.008 270)", border: "1px solid oklch(0.27 0.008 270)" }}
        >
          <div className="flex items-center gap-1.5 text-stencil text-[10px] text-muted-foreground">
            <AlertTriangle size={12} style={{ color: "oklch(0.78 0.20 30)" }} /> Criticals missed
          </div>
          <div className="text-display text-2xl tabular-nums mt-1">{critsMissed.length}</div>
        </div>
      </div>

      {critsMissed.length > 0 && (
        <div className="mt-3 text-stencil text-[10px] text-muted-foreground">
          Open: {critsMissed.map((g) => g.title).join(", ")}
        </div>
      )}

      {/* confirm */}
      <button
        onClick={onConfirm}
        className="mt-6 w-full flex items-center justify-between rounded-2xl px-6 py-5 ember-glow active:scale-[0.99] transition"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
        }}
      >
        <span className="text-stencil text-base tracking-[0.18em]">CONFIRM DAY</span>
        <ArrowRight size={20} strokeWidth={2.75} />
      </button>
      <div className="mt-3 text-center text-mono text-[10px] text-muted-foreground">
        Locks today. No edits after.
      </div>
    </div>
  );
}
