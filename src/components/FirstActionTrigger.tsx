import { useNavigate } from "@tanstack/react-router";
import { Mic, Clock } from "lucide-react";
import { useApp } from "../lib/store";
import { buildDefaultSession, startLiveCoach } from "../lib/liveCoachLaunch";
import { speak } from "../lib/speech";
import { markFirstActionSeen } from "../lib/onboardingState";

export function FirstActionTrigger({ onDismiss }: { onDismiss: () => void }) {
  const { state } = useApp();
  const nav = useNavigate();

  const start = () => {
    markFirstActionSeen();
    const plan = buildDefaultSession(state.training);
    startLiveCoach(plan, 0);
    try {
      speak("Good. Let's begin.", { rate: 0.95 });
    } catch {
      // ignore
    }
    nav({ to: "/livecoach" });
  };
  const later = () => {
    markFirstActionSeen();
    onDismiss();
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center px-4 pb-6 sm:pb-0 animate-fade-in">
      <div
        className="absolute inset-0"
        style={{ background: "oklch(0.06 0.005 270 / 0.78)" }}
        onClick={later}
      />
      <div
        className="relative w-full max-w-md rounded-3xl p-6"
        style={{
          background:
            "linear-gradient(180deg, oklch(0.16 0.012 270) 0%, oklch(0.10 0.006 270) 100%)",
          border: "1px solid oklch(0.32 0.04 50)",
          boxShadow: "0 30px 60px -20px oklch(0 0 0 / 0.85), 0 0 60px -10px oklch(0.72 0.20 55 / 0.35)",
        }}
      >
        <div
          className="mx-auto w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{
            background: "oklch(0.18 0.04 50)",
            border: "1px solid var(--color-ember)",
          }}
        >
          <Mic size={24} strokeWidth={2.25} style={{ color: "var(--color-ember)" }} />
        </div>

        <div className="mt-5 text-center">
          <div className="text-stencil text-[10px] tracking-[0.25em]" style={{ color: "var(--color-ember)" }}>
            FIRST ACTION
          </div>
          <h3 className="text-display text-2xl mt-2 leading-tight">
            Start your first session now.
          </h3>
          <p className="text-sm text-muted-foreground mt-2">
            First win in under two minutes. No idle state.
          </p>
        </div>

        <button
          onClick={start}
          className="mt-6 w-full flex items-center justify-between rounded-2xl px-5 py-4 active:scale-[0.99] transition"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
        >
          <span className="text-stencil text-sm tracking-[0.2em]">START LIVE SESSION</span>
          <Mic size={18} strokeWidth={2.75} />
        </button>
        <button
          onClick={later}
          className="mt-3 w-full flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-stencil text-[11px] text-muted-foreground active:scale-[0.99] transition"
          style={{ border: "1px solid oklch(0.27 0.008 270)" }}
        >
          <Clock size={12} />
          LATER
        </button>
      </div>
    </div>
  );
}
