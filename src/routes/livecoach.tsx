import { createFileRoute, useNavigate, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useReducer, useRef, useState } from "react";
import {
  Volume2,
  VolumeX,
  Pause,
  Play,
  X,
  ChevronLeft,
  
  Mic,
  Camera as CameraIcon,
  CameraOff,
  Minus,
  Plus,
  SkipForward,
} from "lucide-react";
import {
  ensureVoices,
  isSpeechSupported,
  speak,
  stopSpeaking,
  unlockAudio,
} from "../lib/speech";
import { recordAction } from "../lib/actionLog";
import {
  buildInitialSession,
  getCurrentExercise,
  getNextExercise,
  parseRepTarget,
  parseRestSeconds,
  pickCue,
  type SessionState,
} from "../lib/liveCoach";
import { cameraSetupFor, detectExerciseType, pickFormCue } from "../lib/exerciseAwareness";
import { CameraView, type VisionEvent } from "../components/CameraView";
import type { WorkoutDay, WorkoutPlan } from "../lib/workoutPlan";
import { isSupportedForVision } from "../lib/formAnalysis";
import { isManualBuilderPending, clearManualBuilder } from "../lib/liveCoachLaunch";
import { ManualWorkoutBuilder } from "../components/ManualWorkoutBuilder";
import { LiveModeChooser } from "../components/LiveModeChooser";
import { createReportBuilder, saveReport, type ReportBuilder } from "../lib/workoutReport";
import { detectExerciseType as detectType2 } from "../lib/exerciseAwareness";

export const Route = createFileRoute("/livecoach")({
  head: () => ({
    meta: [
      { title: "IRONCLAD Live Coach" },
      { name: "description", content: "Real-time AI voice coaching for your workout." },
    ],
  }),
  component: LiveCoachPage,
});

const STORAGE_KEY = "ironclad:livecoach:session";

type StoredSession = {
  plan: WorkoutPlan;
  dayIndex: number;
};

type Action =
  | { type: "TICK" }
  | { type: "START_PRESET" }
  | { type: "START_SET" }
  | { type: "FINISH_SET"; restSeconds: number }
  | { type: "NEXT_EXERCISE" }
  | { type: "FINISH_WORKOUT" }
  | { type: "SKIP_REST" }
  | { type: "ADD_REST"; seconds: number }
  | { type: "RESET_FOR_DAY"; day: WorkoutDay };

const PRESET_COUNTDOWN = 4; // 3-2-1-Go

function reducer(state: SessionState, action: Action): SessionState {
  switch (action.type) {
    case "RESET_FOR_DAY":
      return buildInitialSession(action.day);
    case "TICK":
      if (state.phase === "rest" && state.restSecondsRemaining > 0) {
        return { ...state, restSecondsRemaining: state.restSecondsRemaining - 1 };
      }
      if (state.phase === "preset" && state.presetSecondsRemaining > 0) {
        return { ...state, presetSecondsRemaining: state.presetSecondsRemaining - 1 };
      }
      return state;
    case "START_PRESET":
      return { ...state, phase: "preset", presetSecondsRemaining: PRESET_COUNTDOWN };
    case "START_SET":
      return { ...state, phase: "active", presetSecondsRemaining: 0 };
    case "FINISH_SET": {
      const isLast = state.setIndex + 1 >= state.totalSets;
      if (isLast) {
        return { ...state, phase: "transition" };
      }
      // Enforce a short minimum rest buffer so the flow never feels rushed.
      const MIN_REST = 3;
      const rest = Math.max(MIN_REST, action.restSeconds || 0);
      return {
        ...state,
        phase: "rest",
        setIndex: state.setIndex + 1,
        restSecondsRemaining: rest,
      };
    }
    case "SKIP_REST":
      return { ...state, restSecondsRemaining: 0 };
    case "ADD_REST":
      return {
        ...state,
        restSecondsRemaining: Math.min(600, state.restSecondsRemaining + action.seconds),
      };
    case "NEXT_EXERCISE":
      return {
        ...state,
        phase: "preset",
        exerciseIndex: state.exerciseIndex + 1,
        setIndex: 0,
        totalSets: 0, // will be patched by effect
        presetSecondsRemaining: PRESET_COUNTDOWN,
        restSecondsRemaining: 0,
      };
    case "FINISH_WORKOUT":
      return { ...state, phase: "done" };
  }
}

function LiveCoachPage() {
  // When a child route is matched (e.g. /livecoach/reports), render only the
  // child outlet — this route file lives at /livecoach but acts as a layout.
  const { pathname } = useLocation();
  // Decide rendering mode once on mount: manual builder (user defines workout)
  // vs plan-based (Auto-built or chat-built plan already in storage).
  const [mode, setMode] = useState<"loading" | "builder" | "plan">("loading");
  useEffect(() => {
    setMode(isManualBuilderPending() ? "builder" : "plan");
  }, []);

  if (pathname !== "/livecoach") return <Outlet />;
  if (mode === "loading") return null;
  if (mode === "builder") {
    return (
      <ManualWorkoutBuilder
        onClose={() => {
          clearManualBuilder();
          setMode("plan");
        }}
      />
    );
  }
  return <PlanLiveCoachPage onShowBuilder={() => setMode("builder")} />;
}

function PlanLiveCoachPage({ onShowBuilder }: { onShowBuilder: () => void }) {
  const navigate = useNavigate();
  const [stored, setStored] = useState<StoredSession | null>(null);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [paused, setPaused] = useState(false);
  const [voiceReady, setVoiceReady] = useState(false);
  const [started, setStarted] = useState(false);

  const [cameraOn, setCameraOn] = useState(false);
  const [liveReps, setLiveReps] = useState(0);
  const [lastSetRepsState, setLastSetRepsState] = useState<number | null>(null);

  // Report builder lives across the whole session.
  const reportRef = useRef<ReportBuilder>(createReportBuilder());
  const lastTrackedExerciseRef = useRef<string>("");
  const lastVisionRepsRef = useRef(0);

  // Load session from storage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) setStored(JSON.parse(raw) as StoredSession);
    } catch {
      // ignore
    }
  }, []);

  const day: WorkoutDay | null = stored?.plan.days[stored.dayIndex] ?? null;

  const idleSession: SessionState = {
    phase: "idle",
    exerciseIndex: 0,
    setIndex: 0,
    totalSets: 0,
    restSecondsRemaining: 0,
    presetSecondsRemaining: 0,
  };
  const [session, dispatch] = useReducer(reducer, day, (d) =>
    d ? buildInitialSession(d) : idleSession,
  );

  // When day arrives async (after mount), rebuild
  useEffect(() => {
    if (day) dispatch({ type: "RESET_FOR_DAY", day });
  }, [day]);

  // Init voices
  useEffect(() => {
    if (!isSpeechSupported()) return;
    ensureVoices().then(() => setVoiceReady(true));
    return () => stopSpeaking();
  }, []);

  // Speak helper (respects mute / volume)
  // Last-spoken line shown centered on screen.
  const [voiceLine, setVoiceLine] = useState<string>("");
  const sayRef = useRef((text: string, interrupt = false) => {
    setVoiceLine(text);
    if (muted) return;
    speak(text, { volume, interrupt });
  });
  useEffect(() => {
    sayRef.current = (text: string, interrupt = false) => {
      setVoiceLine(text);
      if (muted) return;
      speak(text, { volume, interrupt });
    };
  }, [muted, volume]);

  // Tick timer (1Hz) — only when not paused
  useEffect(() => {
    if (paused) return;
    if (session.phase !== "rest" && session.phase !== "preset") return;
    const id = window.setInterval(() => dispatch({ type: "TICK" }), 1000);
    return () => window.clearInterval(id);
  }, [paused, session.phase]);

  // ---- COACHING SIDE EFFECTS ----

  const currentExercise = day ? getCurrentExercise(day, session) : null;
  const nextExercise = day ? getNextExercise(day, session) : null;

  // We always derive total sets from the exercise definition — no extra state needed.
  const effectiveTotalSets = currentExercise?.sets ?? session.totalSets;

  // Reset live rep count whenever the active set changes.
  useEffect(() => {
    setLiveReps(0);
    lastVisionRepsRef.current = 0;
  }, [session.exerciseIndex, session.setIndex, session.phase]);

  // For timed exercises (plank etc.) tick a live counter once per second.
  // We store *elapsed* seconds in liveReps and render *remaining* in the UI.
  // When elapsed >= target, auto-finish the set so the user never has to guess.
  const finishSetRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (session.phase !== "active" || paused || !currentExercise) return;
    const target = parseRepTarget(currentExercise.reps);
    if (target.kind !== "time") return;
    const id = window.setInterval(() => {
      setLiveReps((s) => {
        const next = s + 1;
        if (next >= target.value) {
          window.clearInterval(id);
          // Defer finish to after this render tick.
          setTimeout(() => finishSetRef.current(), 0);
          return target.value;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [session.phase, paused, currentExercise]);

  // Track when a new exercise becomes active so the report builder can capture it.
  useEffect(() => {
    if (!currentExercise) return;
    const key = `${session.exerciseIndex}|${currentExercise.name}`;
    if (lastTrackedExerciseRef.current === key) return;
    lastTrackedExerciseRef.current = key;
    reportRef.current.startExercise(
      currentExercise.name,
      detectType2(currentExercise.name),
      effectiveTotalSets,
      currentExercise.reps,
    );
  }, [currentExercise, session.exerciseIndex, effectiveTotalSets]);

  // Vision-driven coaching: rep callouts + form corrections.
  const handleVisionEvent = (e: VisionEvent) => {
    if (e.qualityOk) reportRef.current.markVisionUsed();
    if (e.newRep) {
      setLiveReps(e.reps);
      lastVisionRepsRef.current = e.reps;
      const target = currentExercise ? parseRepTarget(currentExercise.reps) : null;
      if (target?.kind === "count" && target.value > 0) {
        const left = target.value - e.reps;
        if (left === 2 || left === 1) {
          sayRef.current(pickCue("repsLeft", left));
        }
      }
    }
    if (e.issue && session.phase === "active" && !paused && !muted) {
      sayRef.current(e.issue.message);
      reportRef.current.logIssue(e.issue.code, e.issue.message);
    }
  };

  const visionExercise =
    currentExercise && isSupportedForVision(detectExerciseType(currentExercise.name));

  // Phase-driven cues
  const lastSpokenPhaseRef = useRef<string>("");
  useEffect(() => {
    if (!day || !currentExercise || !started) return;
    const key = `${session.phase}|${session.exerciseIndex}|${session.setIndex}`;
    if (lastSpokenPhaseRef.current === key) return;
    lastSpokenPhaseRef.current = key;

    if (session.phase === "intro") {
      sayRef.current(pickCue("workoutStart", stored!.plan.title), true);
      setTimeout(() => sayRef.current(pickCue("exerciseIntro", currentExercise)), 2200);
      setTimeout(() => dispatch({ type: "START_PRESET" }), 5000);
    } else if (session.phase === "preset") {
      sayRef.current(pickCue("preset", session.setIndex + 1, effectiveTotalSets), true);
    } else if (session.phase === "active") {
      sayRef.current(pickCue("goCue"), true);
    } else if (session.phase === "rest") {
      const rest = parseRestSeconds(currentExercise.rest);
      sayRef.current(pickCue("restStart", rest), true);
    } else if (session.phase === "transition") {
      sayRef.current(pickCue("exerciseDone", currentExercise), true);
      if (nextExercise) {
        setTimeout(() => sayRef.current(pickCue("exerciseIntro", nextExercise)), 2000);
        setTimeout(() => dispatch({ type: "NEXT_EXERCISE" }), 4500);
      } else {
        setTimeout(() => dispatch({ type: "FINISH_WORKOUT" }), 1500);
      }
    } else if (session.phase === "done") {
      sayRef.current(pickCue("workoutEnd"), true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.phase, session.exerciseIndex, session.setIndex, started]);

  // Mid-set encouragement (every ~12s while active) — exercise-aware form cues
  useEffect(() => {
    if (session.phase !== "active" || paused || muted) return;
    const id = window.setInterval(() => {
      if (currentExercise) {
        const type = detectExerciseType(currentExercise.name);
        sayRef.current(pickFormCue(type));
      } else {
        sayRef.current(pickCue("midSet"));
      }
    }, 12000);
    return () => window.clearInterval(id);
  }, [session.phase, paused, muted, currentExercise]);

  // Preset countdown voice (3-2-1)
  useEffect(() => {
    if (session.phase !== "preset") return;
    const sec = session.presetSecondsRemaining;
    if (sec === 3 || sec === 2 || sec === 1) {
      sayRef.current(`${sec}.`, true);
    }
    if (sec === 0) {
      dispatch({ type: "START_SET" });
    }
  }, [session.phase, session.presetSecondsRemaining]);

  // Rest countdown cues — DO NOT auto-advance. User must tap Next Set.
  const restEndAnnouncedRef = useRef(false);
  useEffect(() => {
    if (session.phase !== "rest") {
      restEndAnnouncedRef.current = false;
      return;
    }
    const sec = session.restSecondsRemaining;
    if (sec === 10) sayRef.current(pickCue("restWarn", 10));
    if (sec === 3 || sec === 2 || sec === 1) sayRef.current(`${sec}.`);
    if (sec === 0 && !restEndAnnouncedRef.current) {
      restEndAnnouncedRef.current = true;
      sayRef.current(pickCue("restEnd"), true);
      // No auto-dispatch. Wait for the user to tap NEXT SET.
    }
  }, [session.phase, session.restSecondsRemaining]);

  // ---- UI HANDLERS ----

  const handleStart = () => {
    if (!day) return;
    setStarted(true);
    // user gesture unlocks audio on iOS for both WebSpeech & ElevenLabs
    unlockAudio();
    setTimeout(() => {
      sayRef.current(pickCue("workoutStart", stored!.plan.title), true);
      setTimeout(() => {
        const ex = day.exercises[0];
        if (ex) sayRef.current(pickCue("exerciseIntro", ex));
      }, 2400);
      setTimeout(() => dispatch({ type: "START_PRESET" }), 5400);
    }, 200);
  };

  const handleEnd = () => {
    stopSpeaking();
    // Finalize and save report before navigating away.
    const report = reportRef.current.finalize({
      title: stored?.plan.title || "Live Session",
      mode: "auto",
    });
    if (report.exercises.length > 0) {
      saveReport(report);
      recordAction({
        type: "ended_session",
        label: `Ended auto session · ${report.exercises.length} exercise(s)`,
        success: true,
        route: "/livecoach",
        details: { reportId: report.id, exercises: report.exercises.length },
      });
      if (typeof window !== "undefined") sessionStorage.removeItem(STORAGE_KEY);
      navigate({ to: "/livecoach/report/$id", params: { id: report.id } });
      return;
    }
    recordAction({
      type: "ended_session",
      label: "Ended auto session (no sets logged)",
      success: false,
      error: "no exercises were completed",
      route: "/livecoach",
    });
    if (typeof window !== "undefined") sessionStorage.removeItem(STORAGE_KEY);
    navigate({ to: "/home" });
  };

  const handleFinishSet = () => {
    // Advance state IMMEDIATELY — no perceived delay.
    const reps = lastVisionRepsRef.current || liveReps || null;
    if (reps != null) setLastSetRepsState(reps);
    reportRef.current.logSet(reps ?? undefined);
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate?.(12);
      } catch {
        /* ignore */
      }
    }
    const restSec = currentExercise ? parseRestSeconds(currentExercise.rest) : 60;
    dispatch({ type: "FINISH_SET", restSeconds: restSec });
    // Voice cue fires after the state flip so it doesn't gate the UI.
    sayRef.current(pickCue("setEnd"), true);
  };

  // Keep ref in sync so the timed-exercise auto-finish can call latest version.
  useEffect(() => {
    finishSetRef.current = handleFinishSet;
  });

  const handleSkipRest = () => {
    // Ends the rest countdown but stays in rest phase.
    // User must still tap NEXT SET to begin the next set — no rushed jumps.
    dispatch({ type: "SKIP_REST" });
  };

  const handleAddRest = () => {
    dispatch({ type: "ADD_REST", seconds: 30 });
  };

  const handleNextSet = () => {
    // User-confirmed advance: end rest and start the next set's preset.
    stopSpeaking();
    dispatch({ type: "SKIP_REST" });
    dispatch({ type: "START_PRESET" });
  };

  // SKIP — instantly advance. No confirmation.
  // - In rest: skip rest and jump to next set's preset.
  // - On final set: jump to next exercise (or finish if last).
  // - Mid-set: drop the current set without logging and move on.
  const handleSkip = () => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate?.(8); } catch { /* ignore */ }
    }
    stopSpeaking();
    if (session.phase === "rest") {
      dispatch({ type: "SKIP_REST" });
      dispatch({ type: "START_PRESET" });
      return;
    }
    if (!day) return;
    const isLastSet = session.setIndex + 1 >= (currentExercise?.sets ?? session.totalSets);
    const isLastExercise = session.exerciseIndex + 1 >= day.exercises.length;
    if (isLastSet) {
      if (isLastExercise) {
        dispatch({ type: "FINISH_WORKOUT" });
        sayRef.current(pickCue("workoutEnd"), true);
      } else {
        dispatch({ type: "NEXT_EXERCISE" });
      }
      return;
    }
    // Mid-exercise: skip this set, no rest, straight to next preset.
    dispatch({ type: "FINISH_SET", restSeconds: 0 });
    dispatch({ type: "SKIP_REST" });
    dispatch({ type: "START_PRESET" });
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

  const togglePause = () => {
    if (paused) {
      setPaused(false);
      sayRef.current("Resuming.", true);
    } else {
      setPaused(true);
      stopSpeaking();
    }
  };

  // ---- RENDER ----

  if (!stored || !day) {
    return <LiveModeChooser onManual={onShowBuilder} />;
  }

  const sets = effectiveTotalSets;
  const setNum = Math.min(session.setIndex + 1, sets);
  const repTarget = currentExercise ? parseRepTarget(currentExercise.reps) : null;
  // Last-set rep count (for "Last 9" display).
  const lastSetReps = lastSetRepsState;

  // Brand-new layout: header + centered voice line + floating camera + big LOG SET.
  if (!started) {
    return (
      <div className="min-h-dvh flex flex-col" style={{ background: "oklch(0.10 0.005 270)" }}>
        <header
          className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center justify-between"
          style={{ borderBottom: "1px solid oklch(0.22 0.01 270)" }}
        >
          <button
            onClick={handleEnd}
            className="w-9 h-9 rounded-full flex items-center justify-center"
            style={{
              background: "oklch(0.18 0.008 270)",
              border: "1px solid oklch(0.30 0.01 270)",
            }}
            aria-label="Back"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            LIVE COACH
          </div>
          <div className="w-9" />
        </header>
        <main className="flex-1 px-4 py-5 flex flex-col gap-4 overflow-y-auto">
          <StartScreen
            planTitle={stored.plan.title}
            day={day}
            voiceReady={voiceReady}
            onStart={handleStart}
          />
        </main>
      </div>
    );
  }

  const phaseLabel =
    session.phase === "rest"
      ? `REST ${formatTime(session.restSecondsRemaining)}`
      : session.phase === "preset"
        ? `READY ${session.presetSecondsRemaining || "GO"}`
        : session.phase === "active"
          ? "ACTIVE"
          : session.phase === "transition"
            ? "MOVING ON"
            : session.phase === "done"
              ? "COMPLETE"
              : "—";

  return (
    <div className="min-h-dvh flex flex-col" style={{ background: "oklch(0.10 0.005 270)" }}>
      {/* TOP BAR: Back · Exercise + Set X/Y · Voice + Camera */}
      <header
        className="px-3 pt-[max(env(safe-area-inset-top),10px)] pb-2.5 flex items-center gap-2"
        style={{ borderBottom: "1px solid oklch(0.22 0.01 270)" }}
      >
        <button
          onClick={handleEnd}
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
          aria-label="Back"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="flex-1 min-w-0 text-center">
          <div className="text-display text-sm leading-tight truncate">
            {currentExercise?.name ?? day.day}
          </div>
          <div
            className="text-stencil text-[9px] tracking-[0.2em] mt-0.5"
            style={{ color: "var(--color-ember)" }}
          >
            {currentExercise ? `SET ${setNum}/${sets}` : phaseLabel}
            {paused ? " · PAUSED" : ""}
          </div>
        </div>
        <button
          onClick={() => setMuted((m) => !m)}
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{
            background: muted ? "oklch(0.30 0.15 30)" : "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
          aria-label={muted ? "Unmute" : "Mute"}
        >
          {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>
        <button
          onClick={() => setCameraOn((c) => !c)}
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
          style={{
            background: cameraOn ? "oklch(0.62 0.22 40)" : "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
            color: cameraOn ? "oklch(0.13 0.005 270)" : "var(--color-foreground)",
          }}
          aria-label={cameraOn ? "Disable camera" : "Enable camera"}
        >
          {cameraOn ? <CameraIcon size={15} /> : <CameraOff size={15} />}
        </button>
      </header>

      {/* MAIN: floating camera (top-right ~35% width) over voice line area */}
      <main className="flex-1 relative overflow-hidden">
        {/* Floating camera box */}
        {cameraOn && currentExercise && (
          <div
            className="absolute top-3 right-3 z-10"
            style={{ width: "35%", maxWidth: "180px", minWidth: "120px" }}
          >
            <CameraView
              floating
              active={cameraOn}
              exerciseName={currentExercise.name}
              setupHint={cameraSetupFor(detectExerciseType(currentExercise.name))}
              onToggle={() => setCameraOn((c) => !c)}
              onVisionEvent={handleVisionEvent}
              onError={() => {
                setCameraOn(false);
                sayRef.current("Camera off — continuing.", true);
              }}
            />
          </div>
        )}

        {/* Centered voice feedback line — single line, fades on change */}
        <div className="h-full flex flex-col items-center justify-center px-6 text-center">
          {session.phase === "rest" ? (
            <>
              <div
                className="text-stencil text-[11px] tracking-[0.3em] mb-2"
                style={{ color: "var(--color-ember)" }}
              >
                REST PHASE
              </div>
              <div
                className="text-display tabular-nums leading-none"
                style={{
                  fontSize: "clamp(72px, 22vw, 128px)",
                  color:
                    session.restSecondsRemaining === 0
                      ? "oklch(0.74 0.16 150)"
                      : "var(--color-ember)",
                }}
              >
                {session.restSecondsRemaining > 0
                  ? formatTime(session.restSecondsRemaining)
                  : "READY"}
              </div>
              <div className="text-mono text-[12px] text-muted-foreground mt-3 max-w-[28ch]">
                {session.restSecondsRemaining > 0
                  ? "Breathe. Reset. Tap NEXT SET when ready."
                  : "Recovery complete. Tap NEXT SET to continue."}
              </div>
              {nextExercise && session.setIndex + 1 >= effectiveTotalSets && (
                <div className="text-stencil text-[10px] text-muted-foreground mt-4 tracking-[0.2em]">
                  UP NEXT · {nextExercise.name}
                </div>
              )}
            </>
          ) : (
            <div
              key={voiceLine || phaseLabel}
              className="text-display leading-tight transition-opacity duration-200 animate-in fade-in"
              style={{
                fontSize: "clamp(28px, 7vw, 44px)",
                maxWidth: "32ch",
                minHeight: "1.2em",
              }}
            >
              {voiceLine || (session.phase === "active" ? "Go." : phaseLabel)}
            </div>
          )}
          {session.phase === "preset" && session.presetSecondsRemaining > 0 && (
            <div
              className="text-display tabular-nums mt-4"
              style={{ fontSize: "clamp(56px, 16vw, 96px)", color: "var(--color-ember)" }}
            >
              {session.presetSecondsRemaining}
            </div>
          )}
          {/* Big live countdown for timed exercises (plank, wall sit, etc.) */}
          {session.phase === "active" && repTarget?.kind === "time" && (
            <div className="mt-4 flex flex-col items-center">
              <div
                className="text-display tabular-nums leading-none"
                style={{
                  fontSize: "clamp(64px, 18vw, 112px)",
                  color:
                    Math.max(0, repTarget.value - liveReps) <= 3
                      ? "oklch(0.78 0.20 30)"
                      : "var(--color-ember)",
                }}
              >
                {formatTime(Math.max(0, repTarget.value - liveReps))}
              </div>
              <div className="text-stencil text-[10px] tracking-[0.25em] text-muted-foreground mt-1">
                HOLD
              </div>
            </div>
          )}
          {/* Big live rep count for count exercises */}
          {session.phase === "active" && repTarget?.kind === "count" && (
            <div className="mt-4 flex flex-col items-center">
              <div
                className="text-display tabular-nums leading-none"
                style={{
                  fontSize: "clamp(64px, 18vw, 112px)",
                  color:
                    liveReps >= repTarget.value
                      ? "oklch(0.74 0.16 150)"
                      : "var(--color-foreground)",
                }}
              >
                {liveReps}
                <span
                  className="text-mono"
                  style={{ fontSize: "0.4em", color: "var(--color-muted-foreground)" }}
                >
                  {" / "}
                  {repTarget.value}
                </span>
              </div>
              <div className="text-stencil text-[10px] tracking-[0.25em] text-muted-foreground mt-1">
                REPS
              </div>
            </div>
          )}
          {session.phase === "done" && (
            <button
              onClick={handleEnd}
              className="mt-6 px-6 py-3 rounded-lg text-stencil text-[11px] tracking-[0.18em]"
              style={{
                background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
              }}
            >
              CLOSE
            </button>
          )}
        </div>
      </main>

      {/* BOTTOM: rep counter + LOG SET (active) OR rest timer (rest) */}
      {session.phase !== "done" && (
        <footer
          className="px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3"
          style={{
            borderTop: "1px solid oklch(0.22 0.01 270)",
            background: "oklch(0.12 0.005 270)",
          }}
        >
          {session.phase === "rest" ? (
            <RestPanel
              seconds={session.restSecondsRemaining}
              onSkip={handleSkipRest}
              onAdd={handleAddRest}
              onNext={handleNextSet}
            />
          ) : (
            <>
              {/* Set summary line — reps/time aware. No "Target" word. */}
              <div className="text-mono text-[12px] text-muted-foreground text-center mb-2 tabular-nums">
                Set {setNum}/{sets}
                {repTarget?.kind === "time"
                  ? ` • Time ${formatTime(Math.max(0, repTarget.value - liveReps))}`
                  : repTarget?.kind === "count"
                    ? ` • Reps ${liveReps}/${repTarget.value}`
                    : repTarget?.kind === "amrap"
                      ? ` • Reps ${liveReps} (AMRAP)`
                      : ""}
                {lastSetReps != null ? ` • Last ${lastSetReps}` : ""}
              </div>

              {/* Manual rep adjust — only shown for count-based active sets */}
              {session.phase === "active" && repTarget?.kind !== "time" && (
                <div className="flex items-center justify-center gap-3 mb-2.5">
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
                    style={{ fontSize: "32px", minWidth: "3ch", textAlign: "center" }}
                  >
                    {liveReps}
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

              {/* BIG LOG SET button */}
              <button
                onClick={handleFinishSet}
                disabled={session.phase !== "active"}
                className="w-full rounded-2xl py-5 text-center transition-transform duration-75 active:scale-[0.97] disabled:opacity-40"
                style={{
                  background:
                    session.phase === "active"
                      ? "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))"
                      : "oklch(0.18 0.008 270)",
                  color:
                    session.phase === "active"
                      ? "oklch(0.13 0.005 270)"
                      : "var(--color-muted-foreground)",
                  boxShadow:
                    session.phase === "active"
                      ? "0 12px 30px -14px oklch(0.62 0.22 40 / 0.65)"
                      : "none",
                  border: session.phase === "active" ? "none" : "1px solid oklch(0.30 0.01 270)",
                }}
              >
                <span className="text-stencil text-base tracking-[0.2em]">LOG SET</span>
              </button>

              {/* Skip / Pause / End — always visible, evenly spaced. */}
              <div className="grid grid-cols-3 gap-2 mt-2.5">
                <ControlBtn icon={SkipForward} label="SKIP" onClick={handleSkip} />
                <ControlBtn
                  icon={paused ? Play : Pause}
                  label={paused ? "RESUME" : "PAUSE"}
                  onClick={togglePause}
                  accent={paused}
                />
                <ControlBtn icon={X} label="END" onClick={handleEnd} />
              </div>
            </>
          )}
        </footer>
      )}
    </div>
  );
}

// ---------- UI Bits ----------

function StartScreen({
  planTitle,
  day,
  voiceReady,
  onStart,
}: {
  planTitle: string;
  day: WorkoutDay;
  voiceReady: boolean;
  onStart: () => void;
}) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center gap-5 py-8">
      <div
        className="w-20 h-20 rounded-full flex items-center justify-center"
        style={{
          background:
            "linear-gradient(180deg, oklch(0.78 0.18 55 / 0.2), oklch(0.62 0.22 40 / 0.1))",
          border: "1px solid oklch(0.62 0.22 40 / 0.5)",
        }}
      >
        <Mic size={32} style={{ color: "var(--color-ember)" }} />
      </div>
      <div>
        <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          IRONCLAD LIVE COACH
        </div>
        <h1 className="text-display text-2xl mt-1 leading-tight">{planTitle}</h1>
        <div className="text-mono text-[11px] text-muted-foreground mt-1">
          {day.day} · {day.exercises.length} exercises
        </div>
      </div>
      <ul className="text-mono text-[11px] text-muted-foreground space-y-1.5 max-w-xs">
        <li>· Voice cues every set, rep & rest period</li>
        <li>· Tap NEXT when you finish a set</li>
        <li>· Mute, pause, or replay anytime</li>
      </ul>
      <button
        onClick={onStart}
        className="w-full max-w-xs py-4 rounded-xl text-mono text-xs tracking-wider"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
          boxShadow: "0 10px 30px -10px oklch(0.62 0.22 40 / 0.6)",
        }}
      >
        START SESSION
      </button>
      <div className="text-mono text-[9px] text-muted-foreground">
        {voiceReady ? "VOICE READY" : "INITIALIZING VOICE…"}
      </div>
    </div>
  );
}

function PhasePill({ phase, paused }: { phase: SessionState["phase"]; paused: boolean }) {
  const map: Record<string, { label: string; color: string }> = {
    intro: { label: "STARTING", color: "oklch(0.62 0.22 40)" },
    preset: { label: "GET READY", color: "oklch(0.78 0.18 55)" },
    active: { label: "ACTIVE SET", color: "oklch(0.65 0.20 145)" },
    rest: { label: "RESTING", color: "oklch(0.62 0.15 240)" },
    transition: { label: "MOVING ON", color: "oklch(0.78 0.18 55)" },
    done: { label: "COMPLETE", color: "oklch(0.65 0.20 145)" },
    idle: { label: "IDLE", color: "oklch(0.5 0.01 270)" },
  };
  const m = map[phase] ?? map.idle;
  return (
    <div className="flex items-center gap-2">
      <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: m.color }} />
      <div className="text-stencil text-[10px]" style={{ color: m.color }}>
        {paused ? "PAUSED" : m.label}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-stencil text-[9px] text-muted-foreground">{label}</div>
      <div className="text-display text-base mt-0.5">{value}</div>
    </div>
  );
}

function BigDisplay({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      className="rounded-2xl py-8 text-center"
      style={{
        background: "oklch(0.16 0.008 270)",
        border: `1px solid ${accent ? "oklch(0.62 0.22 40 / 0.6)" : "oklch(0.26 0.01 270)"}`,
      }}
    >
      <div className="text-stencil text-[10px] text-muted-foreground">{label}</div>
      <div
        className="text-display tabular-nums leading-none mt-2"
        style={{
          fontSize: "clamp(56px, 18vw, 96px)",
          color: accent ? "var(--color-ember)" : "var(--color-foreground)",
        }}
      >
        {value}
      </div>
    </div>
  );
}

function ActiveSetCard({
  exercise,
  onFinish,
}: {
  exercise: { name: string; reps: string } | null;
  onFinish: () => void;
}) {
  if (!exercise) return null;
  return (
    <button
      onClick={onFinish}
      className="rounded-2xl py-10 text-center w-full transition active:scale-[0.99]"
      style={{
        background:
          "linear-gradient(180deg, oklch(0.20 0.06 145 / 0.4), oklch(0.14 0.02 145 / 0.2))",
        border: "1px solid oklch(0.65 0.20 145 / 0.5)",
      }}
    >
      <div className="text-stencil text-[10px]" style={{ color: "oklch(0.75 0.18 145)" }}>
        SET IN PROGRESS · TAP WHEN DONE
      </div>
      <div
        className="text-display leading-none mt-3"
        style={{ fontSize: "clamp(40px, 12vw, 64px)" }}
      >
        {exercise.reps}
      </div>
      <div className="text-mono text-[11px] text-muted-foreground mt-2">
        {parseRepTarget(exercise.reps).kind === "time" ? "HOLD" : "REPS"}
      </div>
    </button>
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
      className="flex flex-col items-center gap-1 py-3 rounded-xl transition-transform duration-75 active:scale-90 disabled:opacity-40"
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

function formatTime(s: number): string {
  if (s < 60) return String(s);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

function RestPanel({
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
  const ready = seconds <= 0;
  return (
    <div>
      <div
        className="text-stencil text-[10px] text-center mb-2 tracking-[0.25em]"
        style={{ color: ready ? "oklch(0.74 0.16 150)" : "var(--color-ember)" }}
      >
        {ready ? "READY · TAP NEXT SET" : `RESTING · ${formatTime(seconds)}`}
      </div>
      <button
        onClick={onNext}
        className="w-full rounded-2xl py-5 text-center transition-transform duration-75 active:scale-[0.97]"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
          boxShadow: "0 12px 30px -14px oklch(0.62 0.22 40 / 0.65)",
        }}
      >
        <span className="text-stencil text-base tracking-[0.2em]">NEXT SET</span>
      </button>
      <div className="grid grid-cols-2 gap-2 mt-2.5">
        <button
          onClick={onSkip}
          disabled={ready}
          className="rounded-xl py-3.5 transition-transform duration-75 active:scale-95 disabled:opacity-40"
          style={{
            background: "oklch(0.17 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          <span className="text-stencil text-[11px]">SKIP REST</span>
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
      </div>
    </div>
  );
}
