// Live Coach landing screen — clean two-mode chooser.
// Surfaced when /livecoach is opened directly without a queued session.

import { useNavigate } from "@tanstack/react-router";
import { Bot, Mic, History, ArrowRight, Radio } from "lucide-react";
import { useApp, computeScore } from "../lib/store";
import { startAutoLiveCoach, startManualLiveCoach } from "../lib/liveCoachLaunch";

export function LiveModeChooser() {
  const navigate = useNavigate();
  const { state } = useApp();

  const launchAuto = () => {
    startAutoLiveCoach({
      training: state.training,
      score: computeScore(state.goals),
      streak: state.currentStreak,
    });
    // Force a rerender of /livecoach so it picks up the queued session.
    if (typeof window !== "undefined") window.location.reload();
  };

  const launchManual = () => {
    startManualLiveCoach();
    if (typeof window !== "undefined") window.location.reload();
  };

  return (
    <div
      className="min-h-dvh flex flex-col"
      style={{ background: "oklch(0.10 0.005 270)" }}
    >
      <header
        className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center justify-between"
        style={{ borderBottom: "1px solid oklch(0.22 0.01 270)" }}
      >
        <div>
          <div className="flex items-center gap-1.5">
            <Radio
              size={11}
              className="animate-pulse"
              style={{ color: "var(--color-ember)" }}
            />
            <div
              className="text-stencil text-[10px]"
              style={{ color: "var(--color-ember)" }}
            >
              IRONCLAD LIVE
            </div>
          </div>
          <div className="text-display text-sm leading-tight">Choose your mode</div>
        </div>
        <button
          onClick={() => navigate({ to: "/home" })}
          className="text-stencil text-[10px] px-3 py-2 rounded-lg"
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          BACK
        </button>
      </header>

      <main className="flex-1 px-4 py-6 space-y-3 max-w-xl mx-auto w-full">
        {/* AUTO — premium */}
        <button
          onClick={launchAuto}
          className="block w-full text-left rounded-2xl p-5 relative overflow-hidden active:scale-[0.995] transition"
          style={{
            background:
              "linear-gradient(135deg, oklch(0.24 0.08 50) 0%, oklch(0.14 0.01 270) 70%)",
            border: "1px solid oklch(0.55 0.18 40 / 0.6)",
            boxShadow: "0 18px 40px -18px oklch(0.62 0.22 40 / 0.55)",
          }}
        >
          <div
            className="absolute -right-12 -top-12 w-44 h-44 rounded-full opacity-40 pointer-events-none"
            style={{
              background:
                "radial-gradient(circle, oklch(0.78 0.18 55), transparent 65%)",
            }}
          />
          <div className="flex items-start gap-3 relative">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background:
                  "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
                boxShadow: "0 8px 24px -8px oklch(0.62 0.22 40 / 0.6)",
              }}
            >
              <Bot size={22} strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div
                className="text-stencil text-[10px]"
                style={{ color: "var(--color-ember)" }}
              >
                TAILORED BY IRONCLAD
              </div>
              <div className="text-display text-xl mt-1 leading-tight">
                Train Live with IRONCLAD
              </div>
              <div className="text-mono text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                IRONCLAD builds the session from your goals, score, and time. Voice cues every set.
              </div>
              <ul className="mt-3 space-y-1 text-mono text-[10px] text-muted-foreground">
                <li>· Auto-generated workout structure</li>
                <li>· Sets · reps · rest · form cues</li>
                <li>· Premium guided experience</li>
              </ul>
            </div>
          </div>

          <div
            className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl py-3"
            style={{
              background:
                "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <span className="text-stencil text-sm tracking-[0.18em]">START SESSION</span>
            <ArrowRight size={16} strokeWidth={2.5} />
          </div>
        </button>

        {/* MANUAL — secondary */}
        <button
          onClick={launchManual}
          className="block w-full text-left rounded-2xl p-5 active:scale-[0.995] transition"
          style={{
            background: "oklch(0.14 0.006 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          <div className="flex items-start gap-3">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: "oklch(0.20 0.01 270)",
                color: "var(--color-ember)",
                border: "1px solid oklch(0.30 0.01 270)",
              }}
            >
              <Mic size={20} strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div
                className="text-stencil text-[10px]"
                style={{ color: "var(--color-ember)" }}
              >
                YOU CALL THE SHOTS
              </div>
              <div className="text-display text-xl mt-1 leading-tight">
                Manual Live Mode
              </div>
              <div className="text-mono text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                Tell IRONCLAD what you're doing. Switch exercises any time. Optional reps, sets, rest.
              </div>
            </div>
          </div>

          <div
            className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl py-3"
            style={{
              background: "oklch(0.18 0.008 270)",
              border: "1px solid oklch(0.30 0.01 270)",
            }}
          >
            <span className="text-stencil text-sm tracking-[0.18em]">OPEN MANUAL</span>
            <ArrowRight size={16} />
          </div>
        </button>

        {/* History */}
        <button
          onClick={() => navigate({ to: "/livecoach/reports" })}
          className="w-full flex items-center justify-center gap-2 rounded-xl py-3 active:scale-[0.99] transition mt-4"
          style={{
            background: "transparent",
            border: "1px solid oklch(0.24 0.01 270)",
          }}
        >
          <History size={12} className="text-muted-foreground" />
          <span className="text-stencil text-[10px] text-muted-foreground">
            VIEW PAST SESSIONS
          </span>
        </button>
      </main>
    </div>
  );
}
