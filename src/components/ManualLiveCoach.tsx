// IRONCLAD Live Coach — Manual / Free-Flow Mode.
// User tells the coach what they're doing (text or quick-pick).
// No rigid plan; coach delivers form/pacing/motivation cues
// adapted to the chosen exercise. User can switch any time.

import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Volume2,
  VolumeX,
  Pause,
  Play,
  X,
  RotateCcw,
  Mic,
  Repeat,
  Dumbbell,
  Minus,
  Plus,
} from "lucide-react";
import {
  ensureVoices,
  isSpeechSupported,
  replayLast,
  speak,
  stopSpeaking,
  unlockAudio,
} from "../lib/speech";
import { pickCue } from "../lib/liveCoach";
import { recordAction } from "../lib/actionLog";
import { softenEscalation } from "../lib/escalation";
import { rewardForCategory } from "../lib/rewards";
import { toast } from "sonner";
import {
  cameraSetupFor,
  detectExerciseType,
  pickFormCue,
  type ExerciseType,
} from "../lib/exerciseAwareness";
import { CameraView, type VisionEvent } from "./CameraView";
import { isSupportedForVision } from "../lib/formAnalysis";
import { clearManualSession } from "../lib/liveCoachLaunch";
import { createReportBuilder, saveReport, type ReportBuilder } from "../lib/workoutReport";

type QuickExercise = {
  label: string;
  name: string; // canonical name passed to the analyzer
  type: ExerciseType;
};

const QUICK_PICKS: QuickExercise[] = [
  { label: "Squat", name: "Back Squat", type: "squat" },
  { label: "Bench", name: "Bench Press", type: "bench" },
  { label: "Deadlift", name: "Deadlift", type: "deadlift" },
  { label: "Shoulder Press", name: "Overhead Press", type: "overhead" },
  { label: "Push-ups", name: "Push-ups", type: "pushup" },
  { label: "Pull-ups", name: "Pull-ups", type: "pullup" },
  { label: "Row", name: "Bent-over Row", type: "row" },
  { label: "Lunge", name: "Reverse Lunge", type: "lunge" },
  { label: "Plank", name: "Plank", type: "plank" },
];

// Lightweight free-form parser for "I'm doing squats" / "now doing bench" / "deadlifts".
function parseExerciseInput(raw: string): { name: string; type: ExerciseType } | null {
  const text = raw.trim();
  if (!text) return null;
  // strip filler
  const cleaned = text
    .toLowerCase()
    .replace(/^(i('?| a)m? )?(now |currently )?(doing |on |going to do )?/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  if (!cleaned) return null;
  const type = detectExerciseType(cleaned);
  // Title-case for display.
  const display = cleaned
    .split(/\s+/)
    .map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
  return { name: display, type };
}

// Coerce free text input — defensive validation.
function clampInt(v: string, min: number, max: number): number | null {
  const n = parseInt(v, 10);
  if (Number.isNaN(n)) return null;
  return Math.max(min, Math.min(max, n));
}

type Active = {
  name: string;
  type: ExerciseType;
  startedAt: number;
};

export function ManualLiveCoach() {
  const navigate = useNavigate();

  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [paused, setPaused] = useState(false);
  const [voiceReady, setVoiceReady] = useState(false);

  const [active, setActive] = useState<Active | null>(null);
  const [showSwitch, setShowSwitch] = useState(false);
  const [textInput, setTextInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);

  // Optional set structure
  const [targetReps, setTargetReps] = useState<string>(""); // raw input
  const [targetSets, setTargetSets] = useState<string>("");
  const [restSec, setRestSec] = useState<string>("");
  const [completedSets, setCompletedSets] = useState(0);

  const [cameraOn, setCameraOn] = useState(false);
  const [liveReps, setLiveReps] = useState(0);
  // Rest timer (seconds remaining). 0 = not resting.
  const [restRemaining, setRestRemaining] = useState(0);
  // Two-tap confirm for End — clears after a few seconds.
  const [endArmed, setEndArmed] = useState(false);
  const endTimerRef = useRef<number | null>(null);

  // Report builder lives across the entire manual session.
  const reportRef = useRef<ReportBuilder>(createReportBuilder());
  const lastVisionRepsRef = useRef(0);

  // Init voices
  useEffect(() => {
    if (!isSpeechSupported()) return;
    ensureVoices().then(() => setVoiceReady(true));
    return () => stopSpeaking();
  }, []);

  // Speak helper (respects mute/volume)
  const sayRef = useRef((text: string, interrupt = false) => {
    if (muted) return;
    speak(text, { volume, interrupt });
  });
  useEffect(() => {
    sayRef.current = (text: string, interrupt = false) => {
      if (muted) return;
      speak(text, { volume, interrupt });
    };
  }, [muted, volume]);

  // Periodic free-flow form/motivation cues whenever there's an active exercise.
  useEffect(() => {
    if (!active || paused || muted) return;
    const id = window.setInterval(() => {
      // 70% form cue, 30% motivation
      if (Math.random() < 0.7) {
        sayRef.current(pickFormCue(active.type));
      } else {
        sayRef.current(pickCue("midSet"));
      }
    }, 14000);
    return () => window.clearInterval(id);
  }, [active, paused, muted]);

  // Rest timer countdown (1Hz). When it hits 0, voice "back to work".
  useEffect(() => {
    if (restRemaining <= 0 || paused) return;
    const id = window.setInterval(() => {
      setRestRemaining((s) => {
        const next = s - 1;
        if (next <= 0) {
          sayRef.current("Back to work.", true);
          return 0;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRemaining, paused]);

  // Time-based exercises (plank): tick elapsed seconds while active.
  // When elapsed >= target, auto-finish so the user never has to guess.
  const logSetRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!active || paused || restRemaining > 0) return;
    if (active.type !== "plank") return;
    const target = clampInt(targetReps, 1, 3600); // target hold in seconds
    const id = window.setInterval(() => {
      setLiveReps((s) => {
        const next = s + 1;
        if (target != null && next >= target) {
          window.clearInterval(id);
          setTimeout(() => logSetRef.current(), 0);
          return target;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [active, paused, restRemaining, targetReps]);

  // Vision-driven coaching
  const handleVisionEvent = (e: VisionEvent) => {
    if (e.qualityOk) reportRef.current.markVisionUsed();
    if (e.newRep) {
      setLiveReps(e.reps);
      lastVisionRepsRef.current = e.reps;
    }
    if (e.issue && active && !paused && !muted) {
      sayRef.current(e.issue.message);
      reportRef.current.logIssue(e.issue.code, e.issue.message);
    }
  };

  const visionExercise = active && isSupportedForVision(active.type);
  const repsTargetNum = clampInt(targetReps, 1, 200);
  const setsTargetNum = clampInt(targetSets, 1, 20);
  const restNum = clampInt(restSec, 5, 600);

  // Core actions
  const switchTo = (name: string, type: ExerciseType) => {
    if (!name.trim()) return;
    unlockAudio();
    const isFirst = !active;
    setActive({ name, type, startedAt: Date.now() });
    setLiveReps(0);
    lastVisionRepsRef.current = 0;
    setCompletedSets(0);
    setShowSwitch(false);
    setTextInput("");
    setInputError(null);
    // Track in report builder — closes the previous exercise automatically.
    const plannedSets = clampInt(targetSets, 1, 20) ?? undefined;
    const repsTarget = targetReps.trim() || undefined;
    reportRef.current.startExercise(name, type, plannedSets, repsTarget);
    recordAction({
      type: isFirst ? "started_session" : "switched_exercise",
      label: isFirst ? `Started manual session — ${name}` : `Switched to ${name}`,
      success: true,
      route: "/livecoach",
      details: { exercise: name, exerciseType: type },
    });
    // Progress signal — beginning the session counts as engagement.
    if (isFirst) softenEscalation(20);
    setTimeout(() => {
      if (isFirst) {
        sayRef.current(`Live coach engaged. ${name}. Lock in.`, true);
      } else {
        sayRef.current(`Switched to ${name}. Reset and brace.`, true);
      }
      setTimeout(() => sayRef.current(pickFormCue(type)), 2200);
    }, 150);
  };

  const submitText = () => {
    const trimmed = textInput.trim();
    if (!trimmed) {
      setInputError("Type an exercise or pick one below.");
      return;
    }
    if (trimmed.length > 80) {
      setInputError("Keep it under 80 characters.");
      return;
    }
    const parsed = parseExerciseInput(trimmed);
    if (!parsed) {
      setInputError("Couldn't read that.");
      return;
    }
    switchTo(parsed.name, parsed.type);
  };

  const handleEnd = () => {
    stopSpeaking();
    clearManualSession();
    // Finalize and save report. If the user never picked an exercise, skip saving.
    const report = reportRef.current.finalize({
      title: active ? `Manual · ${active.name}` : "Manual Session",
      mode: "manual",
    });
    if (report.exercises.length > 0) {
      saveReport(report);
      recordAction({
        type: "ended_session",
        label: `Ended manual session · ${report.exercises.length} exercise(s)`,
        success: true,
        route: "/livecoach",
        details: { reportId: report.id, exercises: report.exercises.length },
      });
      navigate({ to: "/livecoach/report/$id", params: { id: report.id } });
      return;
    }
    recordAction({
      type: "ended_session",
      label: "Ended manual session (no exercises logged)",
      success: false,
      error: "no exercises were started",
      route: "/livecoach",
    });
    navigate({ to: "/home" });
  };

  const handleReplay = () => {
    if (muted) return;
    replayLast({ volume });
  };

  const togglePause = () => {
    if (paused) {
      setPaused(false);
      sayRef.current("Back on it.", true);
    } else {
      setPaused(true);
      stopSpeaking();
    }
  };

  const handleLogSet = () => {
    if (!active) return;
    const setNum = completedSets + 1;
    const reps = lastVisionRepsRef.current || liveReps || undefined;
    setCompletedSets((c) => c + 1);
    reportRef.current.logSet(reps);
    setLiveReps(0);
    lastVisionRepsRef.current = 0;
    sayRef.current(pickCue("setEnd"), true);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate?.(12); } catch { /* ignore */ }
    }
    recordAction({
      type: "logged_set",
      label: `Logged set ${setNum} · ${active.name}${reps ? ` · ${reps} reps` : ""}`,
      success: true,
      route: "/livecoach",
      details: { exercise: active.name, set: setNum, reps: reps ?? null },
    });
    // Progress signal — first logged set softens any standing
    // escalation and spikes a contextual reward.
    if (setNum === 1) {
      softenEscalation(45);
      toast.success(rewardForCategory("training"), { duration: 2200 });
    }
    // Auto-start rest timer (default 60s if user didn't set one).
    const rest = restNum ?? 60;
    setRestRemaining(rest);
  };

  // Keep ref in sync so the plank auto-finish can call latest version.
  useEffect(() => {
    logSetRef.current = handleLogSet;
  });

  const handleSkipRest = () => {
    setRestRemaining(0);
    sayRef.current("Skipped. Go.", true);
  };

  const handleAddRest = () => {
    setRestRemaining((s) => Math.min(600, (s || 0) + 30));
  };

  const handleNextSet = () => {
    setRestRemaining(0);
    sayRef.current("Next set. Brace.", true);
  };

  const adjustReps = (delta: number) => {
    setLiveReps((r) => {
      const next = Math.max(0, Math.min(999, r + delta));
      lastVisionRepsRef.current = next;
      return next;
    });
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate?.(6); } catch { /* ignore */ }
    }
  };

  // ---- RENDER ----

  return (
    <div className="min-h-dvh flex flex-col" style={{ background: "oklch(0.10 0.005 270)" }}>
      {/* Top bar */}
      <header
        className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center justify-between"
        style={{ borderBottom: "1px solid oklch(0.22 0.01 270)" }}
      >
        <div>
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            LIVE COACH · MANUAL
          </div>
          <div className="text-display text-sm leading-tight">
            {active ? active.name : "Free Flow"}
          </div>
        </div>
        <button
          onClick={() => {
            // If session never started, just leave.
            if (!active) {
              handleEnd();
              return;
            }
            if (endArmed) {
              if (endTimerRef.current) window.clearTimeout(endTimerRef.current);
              handleEnd();
              return;
            }
            setEndArmed(true);
            if (endTimerRef.current) window.clearTimeout(endTimerRef.current);
            endTimerRef.current = window.setTimeout(() => setEndArmed(false), 3000);
          }}
          className="h-9 px-3 rounded-full flex items-center gap-1.5 transition"
          style={{
            background: endArmed ? "oklch(0.45 0.20 30)" : "oklch(0.18 0.008 270)",
            border: `1px solid ${endArmed ? "oklch(0.65 0.22 30)" : "oklch(0.30 0.01 270)"}`,
            color: endArmed ? "oklch(0.98 0 0)" : "inherit",
          }}
          aria-label={endArmed ? "Tap again to end workout" : "End workout"}
        >
          <X size={14} />
          <span className="text-stencil text-[10px] tracking-wider">
            {endArmed ? "TAP AGAIN" : "END"}
          </span>
        </button>
      </header>

      <main className="flex-1 px-4 py-5 flex flex-col gap-4 overflow-y-auto">
        {!active ? (
          <PickerScreen
            textInput={textInput}
            setTextInput={(v) => {
              setTextInput(v);
              if (inputError) setInputError(null);
            }}
            inputError={inputError}
            voiceReady={voiceReady}
            onSubmit={submitText}
            onPick={(q) => switchTo(q.name, q.type)}
          />
        ) : (
          <>
            {/* Camera + live form awareness */}
            <CameraView
              active={cameraOn}
              exerciseName={active.name}
              setupHint={cameraSetupFor(active.type)}
              onToggle={() => setCameraOn((c) => !c)}
              onVisionEvent={handleVisionEvent}
            />

            {/* Active exercise card */}
            <div
              className="rounded-2xl p-5"
              style={{
                background: "linear-gradient(180deg, oklch(0.18 0.01 60), oklch(0.14 0.008 270))",
                border: "1px solid oklch(0.30 0.02 60 / 0.4)",
              }}
            >
              <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
                CURRENT EXERCISE
              </div>
              <div className="text-display text-2xl leading-tight mt-1">{active.name}</div>

              {/* Set X/Y • Reps R/T (or Time remaining for plank) */}
              <div className="text-mono text-[12px] text-muted-foreground mt-2 tabular-nums">
                Set {completedSets + 1}{setsTargetNum != null ? `/${setsTargetNum}` : ""}
                {active.type === "plank"
                  ? repsTargetNum != null
                    ? ` • Time ${formatMS(Math.max(0, repsTargetNum - liveReps))}`
                    : ` • Time ${formatMS(liveReps)}`
                  : ` • Reps ${liveReps}${repsTargetNum != null ? `/${repsTargetNum}` : ""}`}
              </div>

              {/* Big visible counter — countdown timer for plank, rep count otherwise */}
              {restRemaining === 0 && active.type === "plank" && (
                <div className="flex flex-col items-center mt-4">
                  <div
                    className="text-display tabular-nums leading-none"
                    style={{
                      fontSize: "clamp(56px, 16vw, 96px)",
                      color:
                        repsTargetNum != null && Math.max(0, repsTargetNum - liveReps) <= 3
                          ? "oklch(0.78 0.20 30)"
                          : "var(--color-ember)",
                    }}
                  >
                    {repsTargetNum != null
                      ? formatMS(Math.max(0, repsTargetNum - liveReps))
                      : formatMS(liveReps)}
                  </div>
                  <div className="text-stencil text-[10px] tracking-[0.25em] text-muted-foreground mt-1">
                    HOLD
                  </div>
                </div>
              )}

              {/* Manual ± rep adjust (hidden during plank/time) */}
              {active.type !== "plank" && (
                <div className="flex items-center justify-center gap-3 mt-3">
                  <button
                    onClick={() => adjustReps(-1)}
                    className="w-11 h-11 rounded-full flex items-center justify-center transition-transform duration-75 active:scale-90"
                    style={{
                      background: "oklch(0.17 0.008 270)",
                      border: "1px solid oklch(0.30 0.01 270)",
                    }}
                    aria-label="Subtract rep"
                  >
                    <Minus size={18} />
                  </button>
                  <div
                    className="text-display tabular-nums leading-none"
                    style={{ fontSize: "48px", minWidth: "3ch", textAlign: "center" }}
                  >
                    {liveReps}
                    {repsTargetNum != null && (
                      <span
                        className="text-mono"
                        style={{ fontSize: "0.4em", color: "var(--color-muted-foreground)" }}
                      >
                        {" / "}
                        {repsTargetNum}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => adjustReps(1)}
                    className="w-11 h-11 rounded-full flex items-center justify-center transition-transform duration-75 active:scale-90"
                    style={{
                      background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                      color: "oklch(0.13 0.005 270)",
                    }}
                    aria-label="Add rep"
                  >
                    <Plus size={18} />
                  </button>
                </div>
              )}

              {cameraOn && visionExercise && (
                <div className="text-mono text-[10px] mt-3" style={{ color: "var(--color-ember)" }}>
                  · Live form awareness active
                </div>
              )}
            </div>

            {/* Optional structure */}
            <StructureRow
              reps={targetReps}
              sets={targetSets}
              rest={restSec}
              onReps={setTargetReps}
              onSets={setTargetSets}
              onRest={setRestSec}
            />

            {/* Rest panel OR Action buttons */}
            {restRemaining > 0 ? (
              <ManualRestPanel
                seconds={restRemaining}
                onSkip={handleSkipRest}
                onAdd={handleAddRest}
                onNext={handleNextSet}
              />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleLogSet}
                  className="rounded-xl py-4 text-center transition-transform duration-75 active:scale-[0.97]"
                  style={{
                    background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                    color: "oklch(0.13 0.005 270)",
                    boxShadow: "0 10px 24px -12px oklch(0.62 0.22 40 / 0.6)",
                  }}
                >
                  <span className="text-stencil text-[11px] tracking-wider">LOG SET</span>
                </button>
                <button
                  onClick={() => setShowSwitch(true)}
                  className="rounded-xl py-4 text-center flex items-center justify-center gap-2 transition-transform duration-75 active:scale-[0.97]"
                  style={{
                    background: "oklch(0.17 0.008 270)",
                    border: "1px solid oklch(0.32 0.01 270)",
                  }}
                >
                  <Repeat size={14} />
                  <span className="text-stencil text-[11px]">SWITCH</span>
                </button>
              </div>
            )}
          </>
        )}

        {/* Voice status */}
        {!voiceReady && isSpeechSupported() && (
          <div className="text-mono text-[10px] text-muted-foreground text-center">
            Loading voice…
          </div>
        )}
      </main>

      {/* Bottom controls */}
      {active && (
        <footer
          className="px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3"
          style={{ borderTop: "1px solid oklch(0.22 0.01 270)", background: "oklch(0.13 0.005 270)" }}
        >
          <div className="flex items-center gap-3 mb-3">
            <button
              onClick={() => setMuted((m) => !m)}
              className="w-10 h-10 rounded-full flex items-center justify-center"
              style={{
                background: muted ? "oklch(0.30 0.15 30)" : "oklch(0.18 0.008 270)",
                border: "1px solid oklch(0.30 0.01 270)",
              }}
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              disabled={muted}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className="flex-1"
              style={{ accentColor: "oklch(0.62 0.22 40)" }}
            />
            <div className="text-mono text-[10px] text-muted-foreground w-8 text-right">
              {Math.round(volume * 100)}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <ControlBtn icon={RotateCcw} label="REPLAY" onClick={handleReplay} disabled={muted} />
            <ControlBtn
              icon={paused ? Play : Pause}
              label={paused ? "RESUME" : "PAUSE"}
              onClick={togglePause}
              accent={paused}
            />
          </div>
        </footer>
      )}

      {/* Switch sheet */}
      {showSwitch && (
        <SwitchSheet
          onClose={() => setShowSwitch(false)}
          onPick={(q) => switchTo(q.name, q.type)}
          onText={(name, type) => switchTo(name, type)}
        />
      )}
    </div>
  );
}

// ---------- Sub components ----------

function PickerScreen({
  textInput,
  setTextInput,
  inputError,
  voiceReady,
  onSubmit,
  onPick,
}: {
  textInput: string;
  setTextInput: (v: string) => void;
  inputError: string | null;
  voiceReady: boolean;
  onSubmit: () => void;
  onPick: (q: QuickExercise) => void;
}) {
  return (
    <div className="flex-1 flex flex-col gap-6 py-2">
      <div className="text-center">
        <div
          className="w-16 h-16 mx-auto rounded-full flex items-center justify-center"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55 / 0.2), oklch(0.62 0.22 40 / 0.1))",
            border: "1px solid oklch(0.62 0.22 40 / 0.5)",
          }}
        >
          <Mic size={28} style={{ color: "var(--color-ember)" }} />
        </div>
        <h1 className="text-display text-xl mt-4 leading-tight">What are we training?</h1>
        <p className="text-mono text-[11px] text-muted-foreground mt-1.5 max-w-xs mx-auto">
          Tell IRONCLAD or pick a movement. Switch any time.
        </p>
      </div>

      {/* Free-text input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="space-y-2"
      >
        <div
          className="flex items-center gap-2 rounded-xl px-3 py-2"
          style={{
            background: "oklch(0.16 0.008 270)",
            border: `1px solid ${inputError ? "oklch(0.65 0.22 25 / 0.7)" : "oklch(0.30 0.01 270)"}`,
          }}
        >
          <Dumbbell size={14} className="text-muted-foreground" />
          <input
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            maxLength={80}
            placeholder="e.g. I'm doing squats"
            className="flex-1 bg-transparent outline-none text-mono text-[13px] placeholder:text-muted-foreground"
          />
          <button
            type="submit"
            className="text-stencil text-[10px] px-3 py-1.5 rounded-lg"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            START
          </button>
        </div>
        {inputError && (
          <div className="text-mono text-[10px]" style={{ color: "oklch(0.78 0.2 30)" }}>
            {inputError}
          </div>
        )}
      </form>

      {/* Quick picks */}
      <div>
        <div className="text-stencil text-[10px] text-muted-foreground mb-2">QUICK PICK</div>
        <div className="grid grid-cols-2 gap-2">
          {QUICK_PICKS.map((q) => (
            <button
              key={q.label}
              onClick={() => onPick(q)}
              className="rounded-xl px-3 py-3 text-left active:scale-[0.99] transition"
              style={{
                background: "oklch(0.16 0.008 270)",
                border: "1px solid oklch(0.28 0.01 270)",
              }}
            >
              <div className="text-display text-sm leading-tight">{q.label}</div>
              <div className="text-mono text-[10px] text-muted-foreground mt-0.5 capitalize">
                {q.type}
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="text-mono text-[9px] text-muted-foreground text-center mt-auto">
        {voiceReady ? "VOICE READY" : "INITIALIZING VOICE…"}
      </div>
    </div>
  );
}

function StructureRow({
  reps,
  sets,
  rest,
  onReps,
  onSets,
  onRest,
}: {
  reps: string;
  sets: string;
  rest: string;
  onReps: (v: string) => void;
  onSets: (v: string) => void;
  onRest: (v: string) => void;
}) {
  return (
    <div
      className="rounded-xl p-3"
      style={{
        background: "oklch(0.14 0.006 270)",
        border: "1px solid oklch(0.26 0.01 270)",
      }}
    >
      <div className="text-stencil text-[10px] text-muted-foreground mb-2">
        OPTIONAL STRUCTURE
      </div>
      <div className="grid grid-cols-3 gap-2">
        <NumField label="REPS" value={reps} onChange={onReps} max={200} placeholder="—" />
        <NumField label="SETS" value={sets} onChange={onSets} max={20} placeholder="—" />
        <NumField label="REST(s)" value={rest} onChange={onRest} max={600} placeholder="—" />
      </div>
    </div>
  );
}

function NumField({
  label,
  value,
  onChange,
  max,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <div className="text-stencil text-[9px] text-muted-foreground mb-1">{label}</div>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        value={value}
        maxLength={String(max).length}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ""))}
        placeholder={placeholder}
        className="w-full rounded-lg px-2 py-2 text-mono text-sm tabular-nums text-center bg-transparent outline-none"
        style={{
          background: "oklch(0.18 0.008 270)",
          border: "1px solid oklch(0.30 0.01 270)",
        }}
      />
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-stencil text-[9px] text-muted-foreground">{label}</div>
      <div className="text-display text-base mt-0.5 tabular-nums">{value}</div>
    </div>
  );
}

function ControlBtn({
  icon: Icon,
  label,
  onClick,
  disabled,
  accent,
}: {
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  accent?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center gap-1 py-3 rounded-xl transition active:scale-95 disabled:opacity-40"
      style={{
        background: accent ? "oklch(0.62 0.22 40 / 0.25)" : "oklch(0.17 0.008 270)",
        border: `1px solid ${accent ? "oklch(0.62 0.22 40 / 0.5)" : "oklch(0.28 0.01 270)"}`,
      }}
    >
      <Icon size={16} />
      <span className="text-stencil text-[9px]">{label}</span>
    </button>
  );
}

function SwitchSheet({
  onClose,
  onPick,
  onText,
}: {
  onClose: () => void;
  onPick: (q: QuickExercise) => void;
  onText: (name: string, type: ExerciseType) => void;
}) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const submit = () => {
    const t = text.trim();
    if (!t) {
      setErr("Type something first.");
      return;
    }
    if (t.length > 80) {
      setErr("Keep it under 80 characters.");
      return;
    }
    const parsed = parseExerciseInput(t);
    if (!parsed) {
      setErr("Couldn't read that.");
      return;
    }
    onText(parsed.name, parsed.type);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end"
      style={{ background: "oklch(0.05 0.005 270 / 0.6)" }}
      onClick={onClose}
    >
      <div
        className="w-full rounded-t-3xl p-5 max-h-[80vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "linear-gradient(180deg, oklch(0.14 0.008 270), oklch(0.10 0.005 270))",
          border: "1px solid oklch(0.30 0.01 270)",
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
              SWITCH EXERCISE
            </div>
            <div className="text-display text-lg leading-tight mt-0.5">Now doing…</div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center"
            style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
          >
            <X size={14} />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="space-y-2 mb-4"
        >
          <div
            className="flex items-center gap-2 rounded-xl px-3 py-2"
            style={{
              background: "oklch(0.16 0.008 270)",
              border: `1px solid ${err ? "oklch(0.65 0.22 25 / 0.7)" : "oklch(0.30 0.01 270)"}`,
            }}
          >
            <input
              autoFocus
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (err) setErr(null);
              }}
              maxLength={80}
              placeholder="e.g. now doing bench press"
              className="flex-1 bg-transparent outline-none text-mono text-[13px] placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              className="text-stencil text-[10px] px-3 py-1.5 rounded-lg"
              style={{
                background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
              }}
            >
              GO
            </button>
          </div>
          {err && (
            <div className="text-mono text-[10px]" style={{ color: "oklch(0.78 0.2 30)" }}>
              {err}
            </div>
          )}
        </form>

        <div className="text-stencil text-[10px] text-muted-foreground mb-2">QUICK PICK</div>
        <div className="grid grid-cols-2 gap-2">
          {QUICK_PICKS.map((q) => (
            <button
              key={q.label}
              onClick={() => onPick(q)}
              className="rounded-xl px-3 py-3 text-left active:scale-[0.99] transition"
              style={{
                background: "oklch(0.16 0.008 270)",
                border: "1px solid oklch(0.28 0.01 270)",
              }}
            >
              <div className="text-display text-sm leading-tight">{q.label}</div>
              <div className="text-mono text-[10px] text-muted-foreground mt-0.5 capitalize">
                {q.type}
              </div>
            </button>
          ))}
        </div>

        <div className="h-[max(env(safe-area-inset-bottom),8px)]" />
      </div>
    </div>
  );
}

function formatMS(s: number): string {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

function ManualRestPanel({
  seconds,
  onSkip,
  onAdd,
  onNext,
}: {
  seconds: number;
  onSkip: () => void;
  onAdd: () => void;
  onNext: () => void;
}) {
  return (
    <div
      className="rounded-2xl p-5"
      style={{
        background:
          "linear-gradient(180deg, oklch(0.22 0.06 220), oklch(0.14 0.02 230))",
        border: "1px solid oklch(0.55 0.14 220 / 0.55)",
        boxShadow: "0 18px 40px -22px oklch(0.55 0.18 220 / 0.55)",
      }}
    >
      <div
        className="text-stencil text-[10px] tracking-[0.3em] text-center mb-1"
        style={{ color: "oklch(0.78 0.12 220)" }}
      >
        ● REST
      </div>
      <div
        className="text-display tabular-nums leading-none text-center mb-1"
        style={{
          fontSize: "clamp(64px, 18vw, 96px)",
          color: "oklch(0.92 0.10 220)",
        }}
      >
        {formatMS(seconds)}
      </div>
      <div className="text-mono text-[10px] text-center text-muted-foreground mb-3">
        Breathe. Reset.
      </div>
      <div className="grid grid-cols-3 gap-2">
        <button
          onClick={onSkip}
          className="rounded-xl py-3.5 transition-transform duration-75 active:scale-95"
          style={{
            background: "oklch(0.17 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          <span className="text-stencil text-[11px]">SKIP</span>
        </button>
        <button
          onClick={onAdd}
          className="rounded-xl py-3.5 transition-transform duration-75 active:scale-95"
          style={{
            background: "oklch(0.17 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          <span className="text-stencil text-[11px]">+30s</span>
        </button>
        <button
          onClick={onNext}
          className="rounded-xl py-3.5 transition-transform duration-75 active:scale-95"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
        >
          <span className="text-stencil text-[11px]">NEXT SET</span>
        </button>
      </div>
    </div>
  );
}
