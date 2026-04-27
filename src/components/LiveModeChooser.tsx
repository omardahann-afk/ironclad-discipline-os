// Live Coach landing — premium mode chooser.
// Surfaced when /livecoach is opened directly without a queued session.

import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Camera, ClipboardList, History, Mic, ArrowRight, Radio } from "lucide-react";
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

      <main className="flex-1 px-4 pt-5 pb-6 max-w-xl mx-auto w-full flex flex-col">
        {/* Headline */}
        <div className="mb-4">
          <h1 className="text-display text-[25px] leading-[1.05]">
            Choose training.
          </h1>
        </div>

        <div className="space-y-3">
        {/* AUTO */}
        <button
          onClick={launchAuto}
          className="relative block w-full text-left rounded-[18px] p-4 active:scale-[0.995] transition overflow-hidden"
          style={{
            background:
              "linear-gradient(140deg, oklch(0.30 0.10 50) 0%, oklch(0.16 0.02 60) 45%, oklch(0.12 0.008 270) 100%)",
            border: "1px solid oklch(0.62 0.20 45 / 0.55)",
            boxShadow:
              "0 24px 50px -22px oklch(0.62 0.22 40 / 0.55), inset 0 1px 0 oklch(0.85 0.05 60 / 0.08)",
          }}
        >
          <div className="flex items-center gap-3 relative">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background:
                  "linear-gradient(180deg, oklch(0.82 0.16 60), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
                boxShadow: "0 8px 24px -8px oklch(0.62 0.22 40 / 0.7)",
              }}
            >
              <Camera size={21} strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-display text-[20px] leading-[1.1]">
                Auto Train
              </div>
              <div
                className="text-stencil text-[10px] tracking-[0.18em] mt-1"
                style={{ color: "oklch(0.85 0.08 60)" }}
              >
                CAMERA + VOICE
              </div>
            </div>
            <Mic size={18} strokeWidth={2.5} style={{ color: "oklch(0.85 0.08 60)" }} />
            <ArrowRight size={16} strokeWidth={2.75} />
          </div>
        </button>

        {/* MANUAL */}
        <button
          onClick={launchManual}
          className="block w-full text-left rounded-[18px] p-4 active:scale-[0.995] transition"
          style={{
            background:
              "linear-gradient(180deg, oklch(0.15 0.006 270), oklch(0.12 0.005 270))",
            border: "1px solid oklch(0.45 0.10 50 / 0.55)",
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: "oklch(0.20 0.01 270)",
                color: "var(--color-ember)",
                border: "1px solid oklch(0.32 0.01 270)",
              }}
            >
              <ClipboardList size={21} strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-display text-[20px] leading-[1.1]">
                Manual AI Train
              </div>
              <div
                className="text-stencil text-[10px] tracking-[0.18em] mt-1"
                style={{ color: "oklch(0.78 0.05 60)" }}
              >
                BUILD + LOG
              </div>
            </div>
            <ArrowRight size={16} strokeWidth={2.75} />
          </div>
        </button>

        {/* History */}
        <button
          onClick={openHistory}
          className="w-full flex items-center justify-between rounded-[18px] px-4 py-4 active:scale-[0.99] transition"
          style={{
            background: "oklch(0.13 0.005 270)",
            border: "1px solid oklch(0.22 0.01 270)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <History size={13} className="text-muted-foreground" />
            <div>
              <div className="text-display text-[18px] leading-tight">
                Past Sessions
              </div>
              <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
                History{reportCount > 0 ? ` · ${reportCount}` : ""}
              </div>
            </div>
          </div>
          <ArrowRight size={14} className="text-muted-foreground" />
        </button>
        </div>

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
