import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useApp } from "../lib/store";
import { ArrowRight, Brain, Dumbbell, ShieldCheck, Target, Lock } from "lucide-react";
import { BrandMark } from "../components/Brand";
import { AuthGate } from "../components/AuthGate";
import {
  primeUid,
  setIdentity,
  setCommitmentDays,
  type IdentityType,
  type CommitmentDays,
} from "../lib/onboardingState";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Initiation — IRONCLAD" },
      { name: "description", content: "Commitment ritual. No tutorial. You enter as an operator." },
    ],
  }),
  component: () => (
    <AuthGate>
      <Onboarding />
    </AuthGate>
  ),
});

type Phase = "hook" | "identity" | "commitment" | "lockin";

function Onboarding() {
  const { setState } = useApp();
  const nav = useNavigate();
  const [phase, setPhase] = useState<Phase>("hook");
  const [identity, setIdentityState] = useState<IdentityType | null>(null);
  const [commit, setCommit] = useState<CommitmentDays | null>(null);

  useEffect(() => {
    primeUid();
  }, []);

  const finish = () => {
    if (!identity || !commit) return;
    setIdentity(identity);
    setCommitmentDays(commit);
    // Light haptic if available
    try {
      navigator.vibrate?.(60);
    } catch {
      // ignore
    }
    // Initialize identity in app state. Streak begins at 1, today is day 1.
    setState((s) => ({
      ...s,
      onboarded: true,
      currentStreak: Math.max(1, s.currentStreak || 0),
      bestStreak: Math.max(1, s.bestStreak || 0),
      // Today counts as locked-in so they go straight to /home for the walkthrough
      lastLockInDate: new Date().toISOString().slice(0, 10),
    }));
    nav({ to: "/home" });
  };

  return (
    <div
      className="min-h-dvh flex flex-col px-6 py-8 relative overflow-hidden"
      style={{ background: "oklch(0.08 0.005 270)" }}
    >
      {/* subtle ember glow */}
      <div
        className="absolute inset-0 -z-10 opacity-50 pointer-events-none"
        style={{
          background:
            "radial-gradient(700px 500px at 50% 20%, oklch(0.72 0.20 55 / 0.14), transparent 70%)",
        }}
      />

      <div className="flex items-center justify-between">
        <BrandMark size={22} />
        <div className="text-stencil text-[10px] text-muted-foreground">
          {phase === "hook" && "01 / 04"}
          {phase === "identity" && "02 / 04"}
          {phase === "commitment" && "03 / 04"}
          {phase === "lockin" && "04 / 04"}
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center">
        {phase === "hook" && <HookScreen onContinue={() => setPhase("identity")} />}
        {phase === "identity" && (
          <IdentityScreen
            value={identity}
            onPick={(id) => setIdentityState(id)}
            onContinue={() => setPhase("commitment")}
          />
        )}
        {phase === "commitment" && (
          <CommitmentScreen
            value={commit}
            onPick={(d) => setCommit(d)}
            onContinue={() => setPhase("lockin")}
          />
        )}
        {phase === "lockin" && (
          <LockInScreen identity={identity} commit={commit} onEnter={finish} />
        )}
      </div>
    </div>
  );
}

// ----------------- PHASE 1a: Identity Hook (typewriter) -----------------

function HookScreen({ onContinue }: { onContinue: () => void }) {
  const line1 = "No one's coming to save you.";
  const line2 = "So you decided to become dangerous.";
  const [t1, setT1] = useState("");
  const [t2, setT2] = useState("");
  const [showCta, setShowCta] = useState(false);

  useEffect(() => {
    let i = 0;
    let i2 = 0;
    let timeout1: ReturnType<typeof setTimeout>;
    let timeout2: ReturnType<typeof setTimeout>;
    let ctaTimer: ReturnType<typeof setTimeout>;

    const tick1 = () => {
      i++;
      setT1(line1.slice(0, i));
      if (i < line1.length) {
        timeout1 = setTimeout(tick1, 38);
      } else {
        // pause then start line 2
        timeout1 = setTimeout(() => {
          const tick2 = () => {
            i2++;
            setT2(line2.slice(0, i2));
            if (i2 < line2.length) {
              timeout2 = setTimeout(tick2, 38);
            } else {
              ctaTimer = setTimeout(() => setShowCta(true), 350);
            }
          };
          tick2();
        }, 800);
      }
    };
    const start = setTimeout(tick1, 350);
    return () => {
      clearTimeout(start);
      clearTimeout(timeout1);
      clearTimeout(timeout2);
      clearTimeout(ctaTimer);
    };
  }, []);

  return (
    <div className="animate-fade-in">
      <h1 className="text-display text-3xl sm:text-4xl leading-[1.1] min-h-[2.4em]">
        {t1}
        {t1.length < line1.length && <Caret />}
      </h1>
      <h2
        className="mt-5 text-display text-2xl sm:text-3xl leading-[1.15] min-h-[1.5em]"
        style={{ color: "var(--color-ember)" }}
      >
        {t2}
        {t1 === line1 && t2.length < line2.length && <Caret />}
      </h2>

      <button
        disabled={!showCta}
        onClick={onContinue}
        className="mt-12 w-full flex items-center justify-between rounded-2xl px-6 py-5 transition disabled:opacity-0"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
        }}
      >
        <span className="text-stencil text-sm tracking-[0.2em]">CONTINUE</span>
        <ArrowRight size={20} strokeWidth={2.75} />
      </button>
    </div>
  );
}

function Caret() {
  return (
    <span
      className="inline-block w-[0.55ch] h-[1em] align-[-0.15em] ml-1 animate-pulse"
      style={{ background: "var(--color-ember)" }}
    />
  );
}

// ----------------- PHASE 1b: Identity choice -----------------

const identities: { id: IdentityType; label: string; Icon: React.ComponentType<{ size?: number; strokeWidth?: number }> }[] = [
  { id: "discipline", label: "Discipline", Icon: ShieldCheck },
  { id: "strength", label: "Strength", Icon: Dumbbell },
  { id: "focus", label: "Focus", Icon: Brain },
  { id: "control", label: "Control", Icon: Target },
];

function IdentityScreen({
  value,
  onPick,
  onContinue,
}: {
  value: IdentityType | null;
  onPick: (id: IdentityType) => void;
  onContinue: () => void;
}) {
  return (
    <div className="animate-fade-in">
      <div className="text-stencil text-[11px] tracking-[0.3em]" style={{ color: "var(--color-ember)" }}>
        IDENTITY
      </div>
      <h2 className="text-display text-3xl sm:text-4xl mt-2 leading-[1.05]">
        What are you building?
      </h2>

      <div className="mt-8 grid grid-cols-2 gap-3">
        {identities.map(({ id, label, Icon }) => {
          const active = value === id;
          return (
            <button
              key={id}
              onClick={() => onPick(id)}
              className="card-iron p-5 text-left transition active:scale-[0.98]"
              style={{
                borderColor: active ? "var(--color-ember)" : undefined,
                boxShadow: active
                  ? "0 0 0 1px var(--color-ember), 0 12px 30px -10px oklch(0.72 0.20 55 / 0.45)"
                  : undefined,
                background: active ? "oklch(0.18 0.025 50 / 0.6)" : undefined,
              }}
            >
              <Icon size={22} strokeWidth={2} />
              <div className="mt-3 text-display text-lg">{label}</div>
            </button>
          );
        })}
      </div>

      <button
        disabled={!value}
        onClick={onContinue}
        className="mt-10 w-full flex items-center justify-between rounded-2xl px-6 py-5 transition disabled:opacity-30"
        style={{
          background: value
            ? "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))"
            : "oklch(0.22 0.008 270)",
          color: value ? "oklch(0.13 0.005 270)" : "var(--color-muted-foreground)",
        }}
      >
        <span className="text-stencil text-sm tracking-[0.2em]">CONTINUE</span>
        <ArrowRight size={20} strokeWidth={2.75} />
      </button>
    </div>
  );
}

// ----------------- PHASE 1c: Commitment (micro) -----------------

function CommitmentScreen({
  value,
  onPick,
  onContinue,
}: {
  value: CommitmentDays | null;
  onPick: (d: CommitmentDays) => void;
  onContinue: () => void;
}) {
  const choices: CommitmentDays[] = [7, 14, 30];
  return (
    <div className="animate-fade-in">
      <div className="text-stencil text-[11px] tracking-[0.3em]" style={{ color: "var(--color-ember)" }}>
        COMMITMENT
      </div>
      <h2 className="text-display text-3xl sm:text-4xl mt-2 leading-[1.05]">
        How many days are you<br />committing to?
      </h2>

      <div className="mt-8 space-y-3">
        {choices.map((d) => {
          const active = value === d;
          return (
            <button
              key={d}
              onClick={() => onPick(d)}
              className="w-full card-iron p-5 flex items-center justify-between transition active:scale-[0.99]"
              style={{
                borderColor: active ? "var(--color-ember)" : undefined,
                boxShadow: active
                  ? "0 0 0 1px var(--color-ember), 0 10px 28px -10px oklch(0.72 0.20 55 / 0.4)"
                  : undefined,
                background: active ? "oklch(0.18 0.025 50 / 0.55)" : undefined,
              }}
            >
              <div className="text-display text-2xl tabular-nums">{d} <span className="text-base text-muted-foreground">days</span></div>
              <div
                className="w-5 h-5 rounded-full border-2"
                style={{
                  borderColor: active ? "var(--color-ember)" : "oklch(0.35 0.01 270)",
                  background: active ? "var(--color-ember)" : "transparent",
                }}
              />
            </button>
          );
        })}
      </div>

      <p className="mt-5 text-sm text-muted-foreground">
        Break it, and you start over.
      </p>

      <button
        disabled={!value}
        onClick={onContinue}
        className="mt-8 w-full flex items-center justify-between rounded-2xl px-6 py-5 transition disabled:opacity-30"
        style={{
          background: value
            ? "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))"
            : "oklch(0.22 0.008 270)",
          color: value ? "oklch(0.13 0.005 270)" : "var(--color-muted-foreground)",
        }}
      >
        <span className="text-stencil text-sm tracking-[0.2em]">LOCK IT IN</span>
        <ArrowRight size={20} strokeWidth={2.75} />
      </button>
    </div>
  );
}

// ----------------- PHASE 2: Lock-in confirmation -----------------

function LockInScreen({
  identity,
  commit,
  onEnter,
}: {
  identity: IdentityType | null;
  commit: CommitmentDays | null;
  onEnter: () => void;
}) {
  useEffect(() => {
    try {
      navigator.vibrate?.([30, 40, 80]);
    } catch {
      // ignore
    }
  }, []);

  return (
    <div className="text-center animate-fade-in">
      <div
        className="mx-auto w-20 h-20 rounded-full flex items-center justify-center"
        style={{
          background: "oklch(0.18 0.04 50)",
          border: "1.5px solid var(--color-ember)",
          boxShadow: "0 0 40px -8px oklch(0.72 0.20 55 / 0.7)",
        }}
      >
        <Lock size={32} strokeWidth={2.25} style={{ color: "var(--color-ember)" }} />
      </div>

      <h2 className="text-display text-4xl mt-8 leading-[1.05]">
        Commitment locked.
      </h2>
      <p className="mt-3 text-base text-muted-foreground">
        Day 1 starts now.
      </p>

      {identity && commit && (
        <div
          className="mt-7 inline-flex items-center gap-3 rounded-full px-4 py-2"
          style={{
            background: "oklch(0.16 0.01 270)",
            border: "1px solid oklch(0.32 0.04 50)",
          }}
        >
          <span className="text-stencil text-[10px] tracking-[0.2em]" style={{ color: "var(--color-ember)" }}>
            {identity.toUpperCase()}
          </span>
          <span className="w-1 h-1 rounded-full" style={{ background: "oklch(0.4 0.01 270)" }} />
          <span className="text-mono text-[11px] text-muted-foreground">{commit}-day operator</span>
        </div>
      )}

      <button
        onClick={onEnter}
        className="mt-12 w-full flex items-center justify-between rounded-2xl px-6 py-5 ember-glow"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
        }}
      >
        <span className="text-stencil text-sm tracking-[0.2em]">ENTER</span>
        <ArrowRight size={20} strokeWidth={2.75} />
      </button>
    </div>
  );
}
