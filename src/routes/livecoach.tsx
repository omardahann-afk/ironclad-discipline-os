import { createFileRoute, useNavigate, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect, useReducer, useRef, useState } from "react";
import {
  Volume2,
  VolumeX,
  Pause,
  Play,
  X,
  ChevronLeft,
  SkipForward,
  Mic,
  Camera as CameraIcon,
  CameraOff,
} from "lucide-react";
import {
  ensureVoices,
  isSpeechSupported,
  replayLast,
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
import {
  cameraSetupFor,
  detectExerciseType,
  pickFormCue,
} from "../lib/exerciseAwareness";
import { CameraView, type VisionEvent } from "../components/CameraView";
import type { WorkoutDay, WorkoutPlan } from "../lib/workoutPlan";
import { isSupportedForVision } from "../lib/formAnalysis";
import { isManualSessionPending } from "../lib/liveCoachLaunch";
import { ManualLiveCoach } from "../components/ManualLiveCoach";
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
  | { type: "FINISH_SET" }
  | { type: "NEXT_EXERCISE" }
  | { type: "FINISH_WORKOUT" }
  | { type: "SKIP_REST" }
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
      return { ...state, phase: "rest", setIndex: state.setIndex + 1 };
    }
    case "SKIP_REST":
      return { ...state, restSecondsRemaining: 0 };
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
  // Decide rendering mode once on mount: manual (free-flow) vs plan-based.
  const [mode, setMode] = useState<"loading" | "manual" | "plan">("loading");
  useEffect(() => {
    setMode(isManualSessionPending() ? "manual" : "plan");
  }, []);

  if (pathname !== "/livecoach") return <Outlet />;
  if (mode === "loading") return null;
  if (mode === "manual") return <ManualLiveCoach />;
  return <PlanLiveCoachPage />;
}

function PlanLiveCoachPage() {
  const navigate = useNavigate();
  const [stored, setStored] = useState<StoredSession | null>(null);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [paused, setPaused] = useState(false);
  const [voiceReady, setVoiceReady] = useState(false);
  const [started, setStarted] = useState(false);

  const [cameraOn, setCameraOn] = useState(false);
  const [liveReps, setLiveReps] = useState(0);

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

  // Rest countdown cues + auto-advance
  useEffect(() => {
    if (session.phase !== "rest") return;
    const sec = session.restSecondsRemaining;
    if (sec === 10) sayRef.current(pickCue("restWarn", 10));
    if (sec === 3 || sec === 2 || sec === 1) sayRef.current(`${sec}.`);
    if (sec === 0) {
      sayRef.current(pickCue("restEnd"), true);
      setTimeout(() => dispatch({ type: "START_PRESET" }), 1200);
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
    sayRef.current(pickCue("setEnd"), true);
    reportRef.current.logSet(lastVisionRepsRef.current || undefined);
    setTimeout(() => dispatch({ type: "FINISH_SET" }), 800);
  };

  const handleSkipRest = () => {
    dispatch({ type: "SKIP_REST" });
  };

  const handleReplay = () => {
    if (muted) return;
    replayLast({ volume });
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
    return <LiveModeChooser />;
  }

  const sets = effectiveTotalSets;
  const setNum = Math.min(session.setIndex + 1, sets);
  const repTarget = currentExercise ? parseRepTarget(currentExercise.reps) : null;

  return (
    <div className="min-h-dvh flex flex-col" style={{ background: "oklch(0.10 0.005 270)" }}>
      {/* Top bar */}
      <header
        className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center justify-between"
        style={{ borderBottom: "1px solid oklch(0.22 0.01 270)" }}
      >
        <div>
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            LIVE COACH
          </div>
          <div className="text-display text-sm leading-tight">{day.day}</div>
        </div>
        <button
          onClick={handleEnd}
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
          aria-label="End session"
        >
          <X size={16} />
        </button>
      </header>

      {/* Body */}
      <main className="flex-1 px-4 py-5 flex flex-col gap-4 overflow-y-auto">
        {!started ? (
          <StartScreen
            planTitle={stored.plan.title}
            day={day}
            voiceReady={voiceReady}
            onStart={handleStart}
          />
        ) : (
          <>
            <PhasePill phase={session.phase} paused={paused} />

            {/* Voice / Camera mode toggle — voice is default. */}
            <div
              className="flex items-center gap-2 rounded-xl p-1 self-start"
              style={{
                background: "oklch(0.16 0.008 270)",
                border: "1px solid oklch(0.30 0.01 270)",
              }}
            >
              <button
                onClick={() => setCameraOn(false)}
                className="px-3 py-1.5 rounded-lg text-stencil text-[10px] tracking-[0.18em] transition"
                style={{
                  background: !cameraOn ? "oklch(0.62 0.22 40)" : "transparent",
                  color: !cameraOn ? "oklch(0.13 0.005 270)" : "var(--color-muted-foreground)",
                }}
              >
                VOICE ONLY
              </button>
              <button
                onClick={() => setCameraOn(true)}
                className="px-3 py-1.5 rounded-lg text-stencil text-[10px] tracking-[0.18em] transition"
                style={{
                  background: cameraOn ? "oklch(0.62 0.22 40)" : "transparent",
                  color: cameraOn ? "oklch(0.13 0.005 270)" : "var(--color-muted-foreground)",
                }}
              >
                CAMERA
              </button>
            </div>

            {/* Camera + live vision — only mounted when user opts in.
                Auto-falls-back to voice mode if the camera fails. */}
            {cameraOn && (
              <CameraView
                active={cameraOn}
                exerciseName={currentExercise?.name}
                setupHint={
                  currentExercise
                    ? cameraSetupFor(detectExerciseType(currentExercise.name))
                    : undefined
                }
                onToggle={() => setCameraOn((c) => !c)}
                onVisionEvent={handleVisionEvent}
                onError={() => {
                  // Camera failed — disable so the workout continues uninterrupted.
                  setCameraOn(false);
                  sayRef.current("Camera off. Continuing in voice mode.", true);
                }}
              />
            )}
            {/* Exercise display */}
            {currentExercise && session.phase !== "done" && (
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
                <div className="text-display text-2xl leading-tight mt-1">{currentExercise.name}</div>
                <div className="mt-3 flex items-center gap-4">
                  <Stat label="SET" value={`${setNum}/${sets}`} />
                  <Stat
                    label="REPS"
                    value={
                      cameraOn && visionExercise && session.phase === "active"
                        ? `${liveReps}/${repTarget?.raw ?? currentExercise.reps}`
                        : (repTarget?.raw ?? currentExercise.reps)
                    }
                  />
                  <Stat label="REST" value={currentExercise.rest} />
                </div>
                {currentExercise.weight && (
                  <div className="text-mono text-[11px] text-muted-foreground mt-3">
                    Load: {currentExercise.weight}
                  </div>
                )}
                {cameraOn && visionExercise && (
                  <div className="text-mono text-[10px] mt-3" style={{ color: "var(--color-ember)" }}>
                    · Live form awareness active
                  </div>
                )}
              </div>
            )}

            {/* Phase-specific big display */}
            {session.phase === "preset" && (
              <BigDisplay
                label="GET READY"
                value={String(session.presetSecondsRemaining || "GO")}
                accent
              />
            )}
            {session.phase === "rest" && (
              <BigDisplay
                label="REST"
                value={formatTime(session.restSecondsRemaining)}
                accent={session.restSecondsRemaining <= 10}
              />
            )}
            {session.phase === "active" && (
              <ActiveSetCard
                exercise={currentExercise}
                onFinish={handleFinishSet}
              />
            )}
            {session.phase === "transition" && (
              <BigDisplay label="TRANSITIONING" value="→" accent />
            )}
            {session.phase === "done" && (
              <div className="text-center py-8 space-y-3">
                <div className="text-display text-3xl">SESSION CLOSED</div>
                <div className="text-mono text-xs text-muted-foreground">
                  Discipline held. Log it. Recover.
                </div>
                <button
                  onClick={handleEnd}
                  className="mt-4 px-6 py-3 rounded-lg text-mono text-[11px]"
                  style={{
                    background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                    color: "oklch(0.13 0.005 270)",
                  }}
                >
                  CLOSE
                </button>
              </div>
            )}

            {/* Up next */}
            {nextExercise && session.phase !== "done" && (
              <div
                className="rounded-xl px-4 py-3 flex items-center gap-3"
                style={{ background: "oklch(0.16 0.008 270)", border: "1px solid oklch(0.26 0.01 270)" }}
              >
                <ChevronRight size={14} style={{ color: "var(--color-ember)" }} />
                <div className="flex-1 min-w-0">
                  <div className="text-stencil text-[9px] text-muted-foreground">UP NEXT</div>
                  <div className="text-display text-sm truncate">{nextExercise.name}</div>
                </div>
                <div className="text-mono text-[10px] text-muted-foreground">
                  {nextExercise.sets}×{nextExercise.reps}
                </div>
              </div>
            )}

            {/* Voice status */}
            {!voiceReady && isSpeechSupported() && (
              <div className="text-mono text-[10px] text-muted-foreground text-center">
                Loading voice…
              </div>
            )}
            {!isSpeechSupported() && (
              <div className="text-mono text-[10px] text-center" style={{ color: "oklch(0.75 0.15 30)" }}>
                Voice unavailable on this browser. Visual cues only.
              </div>
            )}
          </>
        )}
      </main>

      {/* Bottom controls */}
      {started && session.phase !== "done" && (
        <footer
          className="px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3"
          style={{ borderTop: "1px solid oklch(0.22 0.01 270)", background: "oklch(0.13 0.005 270)" }}
        >
          {/* Volume slider */}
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
              className="flex-1 accent-current"
              style={{ accentColor: "oklch(0.62 0.22 40)" }}
            />
            <div className="text-mono text-[10px] text-muted-foreground w-8 text-right">
              {Math.round(volume * 100)}
            </div>
          </div>

          {/* Action row */}
          <div className="grid grid-cols-3 gap-2">
            <ControlBtn icon={RotateCcw} label="REPLAY" onClick={handleReplay} disabled={muted} />
            <ControlBtn
              icon={paused ? Play : Pause}
              label={paused ? "RESUME" : "PAUSE"}
              onClick={togglePause}
              accent={paused}
            />
            {session.phase === "rest" ? (
              <ControlBtn icon={SkipForward} label="SKIP REST" onClick={handleSkipRest} />
            ) : (
              <ControlBtn icon={SkipForward} label="NEXT" onClick={handleFinishSet} disabled={session.phase !== "active"} />
            )}
          </div>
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
          background: "linear-gradient(180deg, oklch(0.78 0.18 55 / 0.2), oklch(0.62 0.22 40 / 0.1))",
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
      <div
        className="w-2 h-2 rounded-full animate-pulse"
        style={{ background: m.color }}
      />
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
        background: "linear-gradient(180deg, oklch(0.20 0.06 145 / 0.4), oklch(0.14 0.02 145 / 0.2))",
        border: "1px solid oklch(0.65 0.20 145 / 0.5)",
      }}
    >
      <div className="text-stencil text-[10px]" style={{ color: "oklch(0.75 0.18 145)" }}>
        SET IN PROGRESS · TAP WHEN DONE
      </div>
      <div className="text-display leading-none mt-3" style={{ fontSize: "clamp(40px, 12vw, 64px)" }}>
        {exercise.reps}
      </div>
      <div className="text-mono text-[11px] text-muted-foreground mt-2">REPS TARGET</div>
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

function formatTime(s: number): string {
  if (s < 60) return String(s);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}
