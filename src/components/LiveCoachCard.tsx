import { useNavigate } from "@tanstack/react-router";
import { Mic, Radio, Sparkles } from "lucide-react";
import { useApp } from "../lib/store";
import {
  buildDefaultSession,
  startLiveCoach,
  startManualLiveCoach,
} from "../lib/liveCoachLaunch";

type Variant = "hero" | "compact";

export function LiveCoachCard({ variant = "hero" }: { variant?: Variant }) {
  const navigate = useNavigate();
  const { state } = useApp();

  const launch = () => {
    const plan = buildDefaultSession(state.training);
    startLiveCoach(plan, 0);
    navigate({ to: "/livecoach" });
  };

  const launchManual = () => {
    startManualLiveCoach();
    navigate({ to: "/livecoach" });
  };

  if (variant === "compact") {
    return (
      <div className="space-y-2">
        <button
          onClick={launch}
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
            <Mic size={18} strokeWidth={2.5} />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <div className="text-display text-sm leading-tight">Live Coach</div>
            <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
              Real-time voice coaching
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
          onClick={launchManual}
          className="w-full flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 active:scale-[0.99] transition"
          style={{
            background: "oklch(0.16 0.008 270)",
            border: "1px dashed oklch(0.55 0.18 40 / 0.45)",
          }}
        >
          <Sparkles size={12} style={{ color: "var(--color-ember)" }} />
          <span className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            MANUAL MODE — TELL IRONCLAD WHAT YOU'RE DOING
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <button
        onClick={launch}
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
            <Mic size={22} strokeWidth={2.5} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <Radio size={11} className="animate-pulse" style={{ color: "var(--color-ember)" }} />
              <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
                LIVE COACH
              </div>
            </div>
            <div className="text-display text-xl mt-1 leading-tight">
              Train with IRONCLAD in real time
            </div>
            <div className="text-mono text-[11px] text-muted-foreground mt-1.5">
              Voice cues every set, rep & rest. No screen babysitting.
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
          <span className="text-stencil text-sm tracking-[0.18em]">START LIVE COACH</span>
        </div>
      </button>

      {/* Manual mode launcher */}
      <button
        onClick={launchManual}
        className="w-full flex items-center justify-between rounded-xl px-4 py-3 active:scale-[0.99] transition"
        style={{
          background: "oklch(0.16 0.008 270)",
          border: "1px dashed oklch(0.55 0.18 40 / 0.5)",
        }}
      >
        <div className="flex items-center gap-2">
          <Sparkles size={14} style={{ color: "var(--color-ember)" }} />
          <div className="text-left">
            <div className="text-display text-sm leading-tight">Manual Mode</div>
            <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
              Tell IRONCLAD what you're doing — no plan needed
            </div>
          </div>
        </div>
        <span
          className="text-stencil text-[10px] px-2 py-1 rounded"
          style={{ background: "oklch(0.62 0.22 40 / 0.18)", color: "var(--color-ember)" }}
        >
          OPEN
        </span>
      </button>
    </div>
  );
}

