import { useNavigate } from "@tanstack/react-router";
import { Mic, Radio, Sparkles, Bot, History } from "lucide-react";
import { useApp, computeScore } from "../lib/store";
import {
  startAutoLiveCoach,
  startManualLiveCoach,
} from "../lib/liveCoachLaunch";
import { useFeatureTip } from "../hooks/useTutorial";
import { FeatureIntroSheet } from "./tutorial/FeatureIntroSheet";

type Variant = "hero" | "compact";

export function LiveCoachCard({ variant = "hero" }: { variant?: Variant }) {
  const navigate = useNavigate();
  const { state } = useApp();

  const trainLiveTip = useFeatureTip("trainLive");
  const manualTip = useFeatureTip("manualMode");
  const historyTip = useFeatureTip("pastSessions");

  const launchAuto = () => {
    startAutoLiveCoach({
      training: state.training,
      score: computeScore(state.goals),
      streak: state.currentStreak,
    });
    navigate({ to: "/livecoach" });
  };

  const launchManual = () => {
    startManualLiveCoach();
    navigate({ to: "/livecoach" });
  };

  const openHistory = () => navigate({ to: "/livecoach/reports" });

  const onAuto = () => trainLiveTip.guard(launchAuto);
  const onManual = () => manualTip.guard(launchManual);
  const onHistory = () => historyTip.guard(openHistory);

  if (variant === "compact") {
    return (
      <>
        <div className="space-y-2">
          <button
            onClick={onAuto}
            data-tutorial="home-coach"
            className="w-full flex items-center gap-3 rounded-xl px-4 py-3 active:scale-[0.99] transition"
            style={{
              background: "oklch(0.18 0.012 60)",
              border: "1px solid oklch(0.55 0.18 40 / 0.4)",
            }}
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
              style={{
                background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
              }}
            >
              <Bot size={18} strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0 text-left">
              <div className="text-display text-sm leading-tight">Train Live with IRONCLAD</div>
              <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
                Tailored session, voice-coached
              </div>
            </div>
            <span
              className="text-stencil text-[10px] px-2 py-1 rounded"
              style={{ background: "oklch(0.62 0.22 40 / 0.18)", color: "var(--color-ember)" }}
            >
              START
            </span>
          </button>
          <button
            onClick={onManual}
            className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 active:scale-[0.99] transition"
            style={{
              background: "oklch(0.16 0.008 270)",
              border: "1px dashed oklch(0.55 0.18 40 / 0.45)",
            }}
          >
            <Sparkles size={12} style={{ color: "var(--color-ember)" }} />
            <span className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
              MANUAL MODE
            </span>
          </button>
        </div>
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
      </>
    );
  }

  return (
    <>
      <div className="space-y-2">
        {/* PRIMARY: Auto-tailored */}
        <button
          onClick={onAuto}
          data-tutorial="home-coach"
          className="block w-full text-left rounded-2xl p-5 relative overflow-hidden active:scale-[0.995] transition"
          style={{
            background:
              "linear-gradient(135deg, oklch(0.24 0.08 50) 0%, oklch(0.16 0.01 270) 70%)",
            border: "1px solid oklch(0.55 0.18 40 / 0.55)",
            boxShadow: "0 18px 40px -18px oklch(0.62 0.22 40 / 0.55)",
          }}
        >
          <div
            className="absolute -right-10 -top-10 w-40 h-40 rounded-full opacity-40 pointer-events-none"
            style={{
              background:
                "radial-gradient(circle, oklch(0.78 0.18 55), transparent 65%)",
            }}
          />
          <div className="flex items-start gap-3 relative">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
                boxShadow: "0 8px 24px -8px oklch(0.62 0.22 40 / 0.6)",
              }}
            >
              <Bot size={22} strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <Radio size={11} className="animate-pulse" style={{ color: "var(--color-ember)" }} />
                <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
                  LIVE · AUTO
                </div>
              </div>
              <div className="text-display text-xl mt-1 leading-tight">
                Train Live with IRONCLAD
              </div>
              <div className="text-mono text-[11px] text-muted-foreground mt-1.5">
                Tailored to your goals, score & time. IRONCLAD runs the full session.
              </div>
            </div>
          </div>

          <div
            className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl py-3"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <span className="text-stencil text-sm tracking-[0.18em]">START SESSION</span>
          </div>
        </button>

        {/* SECONDARY: Manual */}
        <button
          onClick={onManual}
          className="w-full flex items-center justify-between rounded-xl px-4 py-3 active:scale-[0.99] transition"
          style={{
            background: "oklch(0.16 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center"
              style={{
                background: "oklch(0.20 0.01 270)",
                color: "var(--color-ember)",
              }}
            >
              <Mic size={15} />
            </div>
            <div className="text-left">
              <div className="text-display text-sm leading-tight">Manual Live Mode</div>
              <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
                You pick the exercises — IRONCLAD coaches each one
              </div>
            </div>
          </div>
          <span
            className="text-stencil text-[10px] px-2 py-1 rounded shrink-0"
            style={{ background: "oklch(0.62 0.22 40 / 0.18)", color: "var(--color-ember)" }}
          >
            OPEN
          </span>
        </button>

        {/* History link */}
        <button
          onClick={onHistory}
          className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 active:scale-[0.99] transition"
          style={{
            background: "transparent",
            border: "1px solid oklch(0.24 0.01 270)",
          }}
        >
          <History size={12} className="text-muted-foreground" />
          <span className="text-stencil text-[10px] text-muted-foreground">
            PAST SESSIONS
          </span>
        </button>
      </div>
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
    </>
  );
}
