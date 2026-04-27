// Live Coach landing — premium mode chooser.
// Surfaced when /livecoach is opened directly without a queued session.

import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bot, Mic, History, ArrowRight, Radio, Sparkles, Hand } from "lucide-react";
import { useApp, computeScore } from "../lib/store";
import { startAutoLiveCoach, startManualLiveCoach } from "../lib/liveCoachLaunch";
import { listReports } from "../lib/workoutReport";
import { useFeatureTip } from "../hooks/useTutorial";
import { FeatureIntroSheet } from "./tutorial/FeatureIntroSheet";

export function LiveModeChooser() {
  const navigate = useNavigate();
  const { state } = useApp();
  const [reportCount, setReportCount] = useState(0);

  const trainLiveTip = useFeatureTip("trainLive");
  const manualTip = useFeatureTip("manualMode");
  const historyTip = useFeatureTip("pastSessions");

  useEffect(() => {
    setReportCount(listReports().length);
  }, []);

  const doAuto = () => {
    startAutoLiveCoach({
      training: state.training,
      score: computeScore(state.goals),
      streak: state.currentStreak,
    });
    if (typeof window !== "undefined") window.location.reload();
  };

  const doManual = () => {
    startManualLiveCoach();
    if (typeof window !== "undefined") window.location.reload();
  };

  const launchAuto = () => trainLiveTip.guard(doAuto);
  const launchManual = () => manualTip.guard(doManual);
  const openHistory = () => historyTip.guard(() => navigate({ to: "/livecoach/reports" }));

  return (
    <div
      className="min-h-dvh flex flex-col"
      style={{ background: "oklch(0.09 0.005 270)" }}
    >
      {/* Top bar */}
      <header
        className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center justify-between"
        style={{ borderBottom: "1px solid oklch(0.20 0.01 270)" }}
      >
        <div className="flex items-center gap-1.5">
          <Radio
            size={11}
            className="animate-pulse"
            style={{ color: "var(--color-ember)" }}
          />
          <div
            className="text-stencil text-[10px] tracking-[0.2em]"
            style={{ color: "var(--color-ember)" }}
          >
            IRONCLAD LIVE
          </div>
        </div>
        <button
          onClick={() => navigate({ to: "/home" })}
          className="text-stencil text-[10px] px-3 py-2 rounded-lg active:scale-95 transition"
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          BACK
        </button>
      </header>

      <main className="flex-1 px-4 pt-8 pb-6 max-w-xl mx-auto w-full flex flex-col">
        {/* Headline */}
        <div className="mb-6">
          <h1 className="text-display text-[28px] leading-[1.05]">
            Choose your <br />
            <span style={{ color: "var(--color-ember)" }}>training mode.</span>
          </h1>
          <p className="text-mono text-[11px] text-muted-foreground mt-2 max-w-[320px]">
            Auto Train uses camera + voice. Manual AI Train logs by hand with AI guidance. Both end with a coaching report.
          </p>
        </div>

        {/* AUTO — primary premium path */}
        <button
          onClick={launchAuto}
          className="relative block w-full text-left rounded-[20px] p-5 active:scale-[0.995] transition overflow-hidden"
          style={{
            background:
              "linear-gradient(140deg, oklch(0.30 0.10 50) 0%, oklch(0.16 0.02 60) 45%, oklch(0.12 0.008 270) 100%)",
            border: "1px solid oklch(0.62 0.20 45 / 0.55)",
            boxShadow:
              "0 24px 50px -22px oklch(0.62 0.22 40 / 0.55), inset 0 1px 0 oklch(0.85 0.05 60 / 0.08)",
          }}
        >
          {/* Glow blob */}
          <div
            className="absolute -right-16 -top-16 w-52 h-52 rounded-full opacity-50 pointer-events-none"
            style={{
              background:
                "radial-gradient(circle, oklch(0.78 0.18 55), transparent 65%)",
            }}
          />
          {/* Recommended ribbon */}
          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles size={10} style={{ color: "oklch(0.13 0.005 270)" }} />
              <div
                className="text-stencil text-[9px] tracking-[0.2em] px-2 py-[3px] rounded-full"
                style={{
                  background: "linear-gradient(180deg, oklch(0.82 0.16 60), oklch(0.68 0.20 45))",
                  color: "oklch(0.13 0.005 270)",
                }}
              >
                RECOMMENDED
              </div>
            </div>
            <div
              className="text-stencil text-[9px] tracking-[0.18em]"
              style={{ color: "oklch(0.85 0.05 60 / 0.7)" }}
            >
              ~{Math.max(20, Math.min(60, state.training?.sessionMinutes || 35))} MIN
            </div>
          </div>

          <div className="mt-4 flex items-start gap-3 relative">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background:
                  "linear-gradient(180deg, oklch(0.82 0.16 60), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
                boxShadow: "0 8px 24px -8px oklch(0.62 0.22 40 / 0.7)",
              }}
            >
              <Bot size={22} strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-display text-[22px] leading-[1.1]">
                Auto Train
              </div>
              <div
                className="text-stencil text-[10px] tracking-[0.18em] mt-1"
                style={{ color: "oklch(0.85 0.08 60)" }}
              >
                CAMERA + VOICE
              </div>
              <div className="text-mono text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                Hands-free. AI watches form, calls reps, and runs the full session for you.
              </div>
            </div>
          </div>

          <div className="relative mt-4 grid grid-cols-3 gap-2">
            <FeaturePill label="AUTO PLAN" />
            <FeaturePill label="VOICE CUES" />
            <FeaturePill label="FORM CHECK" />
          </div>

          <div
            className="relative mt-5 w-full flex items-center justify-center gap-2 rounded-xl py-3.5"
            style={{
              background:
                "linear-gradient(180deg, oklch(0.82 0.16 60), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
              boxShadow: "0 6px 20px -6px oklch(0.62 0.22 40 / 0.7)",
            }}
          >
            <span className="text-stencil text-sm tracking-[0.2em]">START SESSION</span>
            <ArrowRight size={16} strokeWidth={2.75} />
          </div>
        </button>

        {/* MANUAL — secondary path */}
        <button
          onClick={launchManual}
          className="mt-3 block w-full text-left rounded-[20px] p-5 active:scale-[0.995] transition"
          style={{
            background:
              "linear-gradient(180deg, oklch(0.15 0.006 270), oklch(0.12 0.005 270))",
            border: "1px solid oklch(0.28 0.01 270)",
          }}
        >
          <div className="flex items-center justify-between">
            <div
              className="text-stencil text-[9px] tracking-[0.2em]"
              style={{ color: "var(--color-ember)" }}
            >
              NO CAMERA
            </div>
            <Hand size={11} className="text-muted-foreground" />
          </div>

          <div className="mt-3 flex items-start gap-3">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: "oklch(0.20 0.01 270)",
                color: "var(--color-ember)",
                border: "1px solid oklch(0.32 0.01 270)",
              }}
            >
              <Mic size={20} strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-display text-[20px] leading-[1.1]">
                Manual AI Train
              </div>
              <div
                className="text-stencil text-[10px] tracking-[0.18em] mt-1"
                style={{ color: "oklch(0.78 0.05 60)" }}
              >
                LOG + AI GUIDANCE
              </div>
              <div className="text-mono text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                You log each set. AI tracks reps, runs the rest timer, and coaches you between sets.
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2">
            <SecondaryPill label="REP COUNTER" />
            <SecondaryPill label="REST TIMER" />
            <SecondaryPill label="AI CUES" />
          </div>

          <div
            className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl py-3"
            style={{
              background: "oklch(0.18 0.008 270)",
              border: "1px solid oklch(0.30 0.01 270)",
            }}
          >
            <span className="text-stencil text-[12px] tracking-[0.18em]">
              START MANUAL AI TRAIN
            </span>
            <ArrowRight size={14} />
          </div>
        </button>

        {/* History */}
        <button
          onClick={openHistory}
          className="mt-5 w-full flex items-center justify-between rounded-xl px-4 py-3.5 active:scale-[0.99] transition"
          style={{
            background: "transparent",
            border: "1px solid oklch(0.22 0.01 270)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <History size={13} className="text-muted-foreground" />
            <div>
              <div className="text-stencil text-[11px] tracking-[0.18em]">
                PAST SESSIONS
              </div>
              <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
                {reportCount === 0
                  ? "No sessions logged yet"
                  : `${reportCount} session${reportCount === 1 ? "" : "s"} on record`}
              </div>
            </div>
          </div>
          <ArrowRight size={14} className="text-muted-foreground" />
        </button>

        {/* Footer note */}
        <div className="mt-auto pt-6 text-center text-mono text-[10px] text-muted-foreground">
          Every session generates a post-workout report.
        </div>
      </main>

      <FeatureIntroSheet
        open={trainLiveTip.tipOpen}
        featureKey="trainLive"
        onClose={trainLiveTip.closeTip}
        onConfirm={trainLiveTip.confirmTip}
      />
      <FeatureIntroSheet
        open={manualTip.tipOpen}
        featureKey="manualMode"
        onClose={manualTip.closeTip}
        onConfirm={manualTip.confirmTip}
      />
      <FeatureIntroSheet
        open={historyTip.tipOpen}
        featureKey="pastSessions"
        onClose={historyTip.closeTip}
        onConfirm={historyTip.confirmTip}
      />
    </div>
  );
}

function FeaturePill({ label }: { label: string }) {
  return (
    <div
      className="rounded-lg py-1.5 text-center text-stencil text-[9px] tracking-[0.15em]"
      style={{
        background: "oklch(0.13 0.005 270 / 0.55)",
        border: "1px solid oklch(0.45 0.10 50 / 0.4)",
        color: "oklch(0.85 0.08 60)",
      }}
    >
      {label}
    </div>
  );
}

function SecondaryPill({ label }: { label: string }) {
  return (
    <div
      className="rounded-lg py-1.5 text-center text-stencil text-[9px] tracking-[0.15em] text-muted-foreground"
      style={{
        background: "oklch(0.13 0.005 270 / 0.55)",
        border: "1px solid oklch(0.28 0.01 270)",
      }}
    >
      {label}
    </div>
  );
}
