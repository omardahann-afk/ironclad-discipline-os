import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useApp, defaultGoals, type AiTone, type Goal } from "../lib/store";
import { ArrowRight, ArrowLeft, Check } from "lucide-react";
import { BrandMark } from "../components/Brand";
import { AuthGate } from "../components/AuthGate";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Initiation — IRONCLAD" },
      { name: "description", content: "Set your mission. Choose your goals. Pick your tone." },
    ],
  }),
  component: () => (
    <AuthGate>
      <Onboarding />
    </AuthGate>
  ),
});

const tones: { id: AiTone; label: string; desc: string }[] = [
  { id: "commander", label: "Commander", desc: "Sharp. Direct. No comfort." },
  { id: "balanced", label: "Balanced", desc: "Honest. Tactical. Measured." },
  { id: "supportive", label: "Supportive", desc: "Firm but in your corner." },
];

function Onboarding() {
  const { state, setState } = useApp();
  const nav = useNavigate();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(state.name);
  const [mission, setMission] = useState(state.mission);
  const [goals, setGoals] = useState<Goal[]>(state.goals.length ? state.goals : defaultGoals);
  const [threshold, setThreshold] = useState(state.threshold);
  const [tone, setTone] = useState<AiTone>(state.tone);

  const steps = ["Brief", "Name", "Mission", "Goals", "Threshold", "Tone"];
  const total = steps.length;

  const next = () => {
    if (step < total - 1) setStep(step + 1);
    else {
      setState((s) => ({ ...s, onboarded: true, name, mission, goals, threshold, tone }));
      nav({ to: "/home" });
    }
  };
  const back = () => (step > 0 ? setStep(step - 1) : nav({ to: "/" }));

  const canNext =
    step === 0 ||
    (step === 1 && name.trim().length > 0) ||
    (step === 2 && mission.trim().length > 0) ||
    (step === 3 && goals.some((g) => g.weight > 0)) ||
    step === 4 ||
    step === 5;

  return (
    <div className="min-h-dvh flex flex-col px-6 py-8">
      <div className="flex items-center justify-between">
        <button onClick={back} className="p-2 -ml-2 text-muted-foreground">
          <ArrowLeft size={20} />
        </button>
        <BrandMark size={22} />
        <div className="w-9" />
      </div>

      {/* progress */}
      <div className="mt-6 flex gap-1.5">
        {steps.map((_, i) => (
          <div
            key={i}
            className="flex-1 h-1 rounded-full"
            style={{
              background:
                i <= step ? "var(--color-ember)" : "oklch(0.25 0.008 270)",
              transition: "background 300ms",
            }}
          />
        ))}
      </div>
      <div className="mt-3 text-stencil text-[10px] text-muted-foreground">
        {String(step + 1).padStart(2, "0")} / {String(total).padStart(2, "0")} — {steps[step]}
      </div>

      <div className="mt-8 flex-1">
        {step === 0 && (
          <div className="slide-up">
            <div
              className="text-stencil text-[11px] tracking-[0.3em]"
              style={{ color: "var(--color-ember)" }}
            >
              OPERATOR BRIEF
            </div>
            <h2 className="text-display text-4xl mt-2 leading-[1.05]">
              This is not<br />a tracker.
            </h2>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              IRONCLAD is a discipline operating system. You set the standard.
              The system enforces it.
            </p>

            <div className="mt-7 space-y-3">
              <BriefRow
                index="01"
                title="Score drives the day"
                body="Every goal has weight. Hit threshold or you broke."
              />
              <BriefRow
                index="02"
                title="Next Move kills overthinking"
                body="The app surfaces the single highest-leverage task. You execute. Repeat."
              />
              <BriefRow
                index="03"
                title="Lock in. Hold the line."
                body="One daily lock-in. Streaks are identity. No streak = no operator."
              />
            </div>

            <div
              className="mt-7 rounded-xl px-4 py-3"
              style={{
                background: "oklch(0.18 0.03 50 / 0.5)",
                border: "1px dashed oklch(0.55 0.18 55 / 0.5)",
              }}
            >
              <div className="text-mono text-[11px] leading-snug text-foreground/85">
                You are about to operate as IRONCLAD.
                <br />
                <span style={{ color: "var(--color-ember)" }}>
                  Operators execute. Civilians hesitate.
                </span>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="slide-up">
            <h2 className="text-display text-3xl">What do we call you?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Your name will appear when the system speaks to you. Use what you'd want shouted at you.
            </p>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Operator name"
              className="mt-8 w-full bg-transparent border-b-2 border-border focus:border-ember outline-none text-display text-2xl pb-3"
              style={{ borderColor: name ? "var(--color-ember)" : undefined }}
            />
          </div>
        )}

        {step === 2 && (
          <div className="slide-up">
            <h2 className="text-display text-3xl">Why are you here?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              One sentence. The reason you'll come back when it gets hard.
            </p>
            <textarea
              autoFocus
              value={mission}
              onChange={(e) => setMission(e.target.value)}
              rows={4}
              placeholder="To stop being the man I used to be."
              className="mt-8 w-full card-iron p-4 text-base outline-none focus:ember-glow resize-none"
            />
          </div>
        )}

        {step === 3 && (
          <div className="slide-up">
            <h2 className="text-display text-3xl">Pick your battles.</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Toggle goals on or off. Total weight must be 100. Critical goals are required for the streak.
            </p>
            <div className="mt-2 text-mono text-xs">
              Total:{" "}
              <span style={{ color: goals.reduce((s, g) => s + g.weight, 0) === 100 ? "var(--color-success)" : "var(--color-ember)" }}>
                {goals.reduce((s, g) => s + g.weight, 0)} / 100
              </span>
            </div>
            <div className="mt-4 space-y-2">
              {goals.map((g) => (
                <div key={g.id} className="card-iron p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-display">{g.title}</span>
                        {g.critical && (
                          <span
                            className="text-stencil text-[9px] px-1.5 py-0.5 rounded"
                            style={{ background: "oklch(0.62 0.22 25 / 0.2)", color: "oklch(0.78 0.2 30)" }}
                          >
                            Critical
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">{g.target}</div>
                    </div>
                    <input
                      type="number"
                      value={g.weight}
                      min={0}
                      max={50}
                      onChange={(e) =>
                        setGoals((arr) =>
                          arr.map((x) => (x.id === g.id ? { ...x, weight: Math.max(0, Math.min(50, +e.target.value || 0)) } : x))
                        )
                      }
                      className="w-14 text-center bg-secondary rounded-md py-1.5 text-display tabular-nums outline-none"
                    />
                    <button
                      onClick={() =>
                        setGoals((arr) => arr.map((x) => (x.id === g.id ? { ...x, critical: !x.critical } : x)))
                      }
                      className="text-[10px] text-stencil px-2 py-1 rounded border border-border"
                    >
                      {g.critical ? "Crit ✓" : "Crit"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="slide-up">
            <h2 className="text-display text-3xl">Where's the line?</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Minimum daily score to keep your streak alive. Below this — you broke.
            </p>
            <div className="mt-10 text-center">
              <div className="text-display text-7xl tabular-nums" style={{ color: "var(--color-ember)" }}>
                {threshold}
              </div>
              <div className="text-mono text-xs text-muted-foreground">/ 100</div>
            </div>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={threshold}
              onChange={(e) => setThreshold(+e.target.value)}
              className="mt-8 w-full accent-[oklch(0.72_0.20_55)]"
            />
            <div className="mt-2 flex justify-between text-mono text-xs text-muted-foreground">
              <span>50 — soft</span>
              <span>75 — standard</span>
              <span>95 — savage</span>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="slide-up">
            <h2 className="text-display text-3xl">Pick the voice.</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              How should the system speak to you when you're winning — and when you're not.
            </p>
            <div className="mt-8 space-y-3">
              {tones.map((t) => {
                const active = tone === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setTone(t.id)}
                    className="w-full text-left card-iron p-5 transition-all"
                    style={{
                      borderColor: active ? "var(--color-ember)" : undefined,
                      boxShadow: active ? "0 0 0 1px var(--color-ember), 0 8px 30px -8px oklch(0.72 0.20 55 / 0.4)" : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-display text-lg">{t.label}</div>
                      {active && <Check size={18} style={{ color: "var(--color-ember)" }} />}
                    </div>
                    <div className="text-sm text-muted-foreground mt-1">{t.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <button
        disabled={!canNext}
        onClick={next}
        className="mt-8 flex items-center justify-between rounded-2xl px-6 py-5 disabled:opacity-40 transition"
        style={{
          background: canNext
            ? "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))"
            : "oklch(0.22 0.008 270)",
          color: canNext ? "oklch(0.13 0.005 270)" : "var(--color-muted-foreground)",
        }}
      >
        <span className="text-stencil text-sm">{step === total - 1 ? "Lock In" : "Continue"}</span>
        <ArrowRight size={20} strokeWidth={2.5} />
      </button>
    </div>
  );
}

function BriefRow({
  index,
  title,
  body,
}: {
  index: string;
  title: string;
  body: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div
        className="text-stencil text-[11px] tabular-nums tracking-[0.18em] pt-0.5"
        style={{ color: "var(--color-ember)" }}
      >
        {index}
      </div>
      <div className="flex-1">
        <div className="text-display text-base leading-tight">{title}</div>
        <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
          {body}
        </div>
      </div>
    </div>
  );
}
