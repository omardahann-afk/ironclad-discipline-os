// Minimal, performant camera preview for Live Coach.
// Front/back switching, mirror on front, graceful permission handling.
// Optionally runs MediaPipe Pose detection on the live feed and surfaces
// rep counts + form corrections to the parent.

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, RefreshCw, AlertTriangle, Eye } from "lucide-react";
import {
  POSE_CONNECTIONS,
  startPoseEngine,
  type PoseEngineHandle,
  type PoseFrame,
} from "../lib/poseDetection";
import {
  createFormAnalyzer,
  isSupportedForVision,
  type AnalysisResult,
} from "../lib/formAnalysis";
import { detectExerciseType, type ExerciseType } from "../lib/exerciseAwareness";

type Facing = "user" | "environment";

export type VisionEvent = {
  reps: number;
  newRep: boolean;
  issue?: { code: string; message: string };
  qualityOk: boolean;
  qualityNote?: string;
};

export function CameraView({
  active,
  setupHint,
  exerciseName,
  onToggle,
  onVisionEvent,
  onError: onErrorProp,
  floating = false,
}: {
  active: boolean;
  setupHint?: string;
  exerciseName?: string | null;
  onToggle: () => void;
  onVisionEvent?: (e: VisionEvent) => void;
  /** Fired when camera fails — parent can auto-disable to keep session running. */
  onError?: (message: string) => void;
  /** Render as a small floating box (top-right ~25%) instead of a full card. */
  floating?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const engineRef = useRef<PoseEngineHandle | null>(null);
  const onVisionEventRef = useRef(onVisionEvent);
  onVisionEventRef.current = onVisionEvent;
  const onErrorRef = useRef(onErrorProp);
  onErrorRef.current = onErrorProp;

  const [facing, setFacing] = useState<Facing>("environment");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [poseReady, setPoseReady] = useState(false);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);

  const exerciseType: ExerciseType = exerciseName
    ? detectExerciseType(exerciseName)
    : "generic";
  const visionEnabled = isSupportedForVision(exerciseType);

  // Start/stop camera stream
  useEffect(() => {
    let cancelled = false;

    async function start() {
      setError(null);
      setLoading(true);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera not supported on this browser.");
        }
        // Reduced resolution (640x480) for lower CPU + smoother coaching.
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 24, max: 30 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Camera unavailable";
        if (!cancelled) {
          setError(msg);
          // Notify parent so the session can auto-fall-back to voice mode.
          onErrorRef.current?.(msg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    function stop() {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) videoRef.current.srcObject = null;
    }

    if (active) start();
    else stop();

    return () => {
      cancelled = true;
      stop();
    };
  }, [active, facing]);

  // Start/stop pose engine — only when camera is active AND vision-supported exercise
  useEffect(() => {
    if (!active || !visionEnabled || error) {
      engineRef.current?.stop();
      engineRef.current = null;
      setPoseReady(false);
      setAnalysis(null);
      return;
    }
    const v = videoRef.current;
    if (!v) return;

    const analyzer = createFormAnalyzer(exerciseType);
    let lastReportedReps = 0;
    let lastIssueAt = 0;
    let lastIssueCode = "";

    const handle = startPoseEngine(
      v,
      {
        onReady: () => setPoseReady(true),
        onError: (e) => {
          // eslint-disable-next-line no-console
          console.warn("pose engine error", e);
          setPoseReady(false);
        },
        onFrame: (frame: PoseFrame) => {
          const result = analyzer.update(frame);
          drawSkeleton(canvasRef.current, v, frame, facing === "user");
          setAnalysis(result);

          // Emit events upstream (rep + issue), throttled.
          const cb = onVisionEventRef.current;
          if (!cb) return;

          const newRep = result.reps > lastReportedReps;
          if (newRep) lastReportedReps = result.reps;

          let issue: VisionEvent["issue"] | undefined;
          const top = result.issues[0];
          if (top) {
            const now = frame.timestampMs;
            // throttle: same code at most every 4s, any cue at most every 2.5s
            if (
              now - lastIssueAt > 2500 &&
              !(top.code === lastIssueCode && now - lastIssueAt < 4000)
            ) {
              issue = { code: top.code, message: top.message };
              lastIssueAt = now;
              lastIssueCode = top.code;
            }
          }

          if (newRep || issue || !result.qualityOk) {
            cb({
              reps: result.reps,
              newRep,
              issue,
              qualityOk: result.qualityOk,
              qualityNote: result.qualityNote,
            });
          }
        },
      },
      { fps: 15 },
    );
    engineRef.current = handle;
    return () => {
      handle.stop();
      engineRef.current = null;
    };
  }, [active, visionEnabled, exerciseType, error, facing]);

  if (!active) {
    if (floating) return null;
    return (
      <button
        onClick={onToggle}
        className="w-full rounded-xl px-4 py-3 flex items-center gap-3 active:scale-[0.99] transition"
        style={{
          background: "oklch(0.16 0.008 270)",
          border: "1px solid oklch(0.30 0.01 270)",
        }}
      >
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center"
          style={{
            background: "oklch(0.62 0.22 40 / 0.18)",
            color: "var(--color-ember)",
          }}
        >
          <Camera size={16} />
        </div>
        <div className="flex-1 text-left">
          <div className="text-display text-sm leading-tight">Enable Camera</div>
          <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
            Live form awareness for supported lifts.
          </div>
        </div>
        <span
          className="text-stencil text-[9px] px-2 py-1 rounded"
          style={{ background: "oklch(0.20 0.01 270)", color: "var(--color-ember)" }}
        >
          ON
        </span>
      </button>
    );
  }

  if (floating) {
    return (
      <div
        className="rounded-xl overflow-hidden relative shadow-lg"
        style={{
          background: "oklch(0.10 0.005 270)",
          border: "1px solid oklch(0.30 0.01 270)",
          aspectRatio: "3 / 4",
          width: "100%",
        }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="absolute inset-0 w-full h-full object-cover"
          style={{
            transform: facing === "user" ? "scaleX(-1)" : undefined,
            background: "black",
          }}
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
        {error && (
          <div className="absolute inset-0 flex items-center justify-center text-center px-2">
            <div className="text-mono text-[9px] text-muted-foreground">Camera off</div>
          </div>
        )}
        {!error && loading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="text-mono text-[9px] text-muted-foreground">…</div>
          </div>
        )}
        {!error && !loading && (
          <div
            className="absolute top-1 right-1 flex items-center gap-1 px-1.5 py-0.5 rounded-full backdrop-blur-md"
            style={{ background: "oklch(0.10 0.005 270 / 0.7)" }}
          >
            <span
              className="w-1 h-1 rounded-full animate-pulse"
              style={{ background: "var(--color-ember)" }}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="rounded-2xl overflow-hidden relative"
      style={{
        background: "oklch(0.10 0.005 270)",
        border: "1px solid oklch(0.30 0.01 270)",
        aspectRatio: "3 / 4",
      }}
    >
      {/* Video */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="absolute inset-0 w-full h-full object-cover"
        style={{
          transform: facing === "user" ? "scaleX(-1)" : undefined,
          background: "black",
        }}
      />
      {/* Skeleton canvas (rendered on top of video, NOT mirrored — drawSkeleton handles flip) */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Loading state */}
      {loading && !error && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="text-mono text-[11px] text-muted-foreground">
            Activating camera…
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center gap-2">
          <AlertTriangle size={20} style={{ color: "oklch(0.75 0.15 30)" }} />
          <div className="text-display text-sm">Camera blocked</div>
          <div className="text-mono text-[10px] text-muted-foreground max-w-[220px]">
            {error}
          </div>
        </div>
      )}

      {/* Top overlay: setup hint OR quality warning */}
      {!error && (setupHint || (analysis && !analysis.qualityOk)) && (
        <div
          className="absolute top-2 left-2 right-2 rounded-lg px-3 py-2 backdrop-blur-md"
          style={{
            background:
              analysis && !analysis.qualityOk
                ? "oklch(0.30 0.15 30 / 0.7)"
                : "oklch(0.10 0.005 270 / 0.7)",
            border: "1px solid oklch(0.30 0.01 270 / 0.7)",
          }}
        >
          <div
            className="text-stencil text-[9px]"
            style={{
              color:
                analysis && !analysis.qualityOk
                  ? "oklch(0.95 0.05 30)"
                  : "var(--color-ember)",
            }}
          >
            {analysis && !analysis.qualityOk ? "REFRAME" : "CAMERA SETUP"}
          </div>
          <div className="text-mono text-[10px] mt-0.5 leading-snug">
            {analysis && !analysis.qualityOk
              ? analysis.qualityNote || "Adjust angle."
              : setupHint}
          </div>
        </div>
      )}

      {/* Live form correction toast */}
      {!error &&
        analysis &&
        analysis.qualityOk &&
        analysis.issues[0] && (
          <div
            className="absolute left-2 right-2 rounded-lg px-3 py-2 backdrop-blur-md"
            style={{
              top: "60px",
              background: "oklch(0.30 0.15 60 / 0.75)",
              border: "1px solid oklch(0.78 0.18 55 / 0.7)",
            }}
          >
            <div
              className="text-stencil text-[9px]"
              style={{ color: "oklch(0.98 0.05 60)" }}
            >
              FORM
            </div>
            <div className="text-display text-sm mt-0.5 leading-tight">
              {analysis.issues[0].message}
            </div>
          </div>
        )}

      {/* Rep counter HUD (bottom-left) */}
      {!error && visionEnabled && (
        <div
          className="absolute left-2 rounded-xl px-3 py-2 backdrop-blur-md flex items-center gap-2"
          style={{
            bottom: "56px",
            background: "oklch(0.10 0.005 270 / 0.75)",
            border: "1px solid oklch(0.62 0.22 40 / 0.5)",
          }}
        >
          <Eye size={14} style={{ color: "var(--color-ember)" }} />
          <div>
            <div className="text-stencil text-[8px] text-muted-foreground">REPS</div>
            <div className="text-display text-xl tabular-nums leading-none">
              {analysis?.reps ?? 0}
            </div>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
        <button
          onClick={onToggle}
          className="px-3 py-2 rounded-lg flex items-center gap-1.5 backdrop-blur-md"
          style={{
            background: "oklch(0.10 0.005 270 / 0.7)",
            border: "1px solid oklch(0.30 0.01 270 / 0.7)",
          }}
          aria-label="Disable camera"
        >
          <CameraOff size={14} />
          <span className="text-stencil text-[9px]">OFF</span>
        </button>
        <button
          onClick={() => setFacing((f) => (f === "user" ? "environment" : "user"))}
          className="px-3 py-2 rounded-lg flex items-center gap-1.5 backdrop-blur-md"
          style={{
            background: "oklch(0.10 0.005 270 / 0.7)",
            border: "1px solid oklch(0.30 0.01 270 / 0.7)",
          }}
          aria-label="Switch camera"
        >
          <RefreshCw size={14} />
          <span className="text-stencil text-[9px]">FLIP</span>
        </button>
      </div>

      {/* Live indicator */}
      {!error && !loading && (
        <div
          className="absolute top-2 right-2 flex items-center gap-1 px-2 py-1 rounded-full backdrop-blur-md"
          style={{
            background: "oklch(0.10 0.005 270 / 0.7)",
            border: `1px solid ${
              visionEnabled && poseReady
                ? "oklch(0.65 0.20 145 / 0.6)"
                : "oklch(0.62 0.22 40 / 0.5)"
            }`,
          }}
        >
          <span
            className="w-1.5 h-1.5 rounded-full animate-pulse"
            style={{
              background:
                visionEnabled && poseReady
                  ? "oklch(0.75 0.20 145)"
                  : "var(--color-ember)",
            }}
          />
          <span
            className="text-stencil text-[9px]"
            style={{
              color:
                visionEnabled && poseReady
                  ? "oklch(0.85 0.18 145)"
                  : "var(--color-ember)",
            }}
          >
            {visionEnabled
              ? poseReady
                ? "VISION"
                : "LOADING VISION"
              : "LIVE"}
          </span>
        </div>
      )}
    </div>
  );
}

// ---- Skeleton drawing ----

function drawSkeleton(
  canvas: HTMLCanvasElement | null,
  video: HTMLVideoElement,
  frame: PoseFrame,
  mirror: boolean,
) {
  if (!canvas) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // The video is rendered with object-cover — compute the source crop offsets.
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;
  const srcAspect = vw / vh;
  const dstAspect = w / h;
  let scale: number;
  let offX = 0;
  let offY = 0;
  if (srcAspect > dstAspect) {
    // video wider than canvas — crop horizontally
    scale = h / vh;
    offX = (w - vw * scale) / 2;
  } else {
    scale = w / vw;
    offY = (h - vh * scale) / 2;
  }

  ctx.scale(dpr, dpr);

  const project = (x: number, y: number) => {
    let px = x * vw * scale + offX;
    if (mirror) px = w - px;
    const py = y * vh * scale + offY;
    return [px, py] as const;
  };

  ctx.lineWidth = 3;
  ctx.strokeStyle = "oklch(0.78 0.18 55 / 0.85)";
  for (const [a, b] of POSE_CONNECTIONS) {
    const pa = frame.landmarks[a];
    const pb = frame.landmarks[b];
    if (!pa || !pb) continue;
    if ((pa.visibility ?? 0) < 0.3 || (pb.visibility ?? 0) < 0.3) continue;
    const [ax, ay] = project(pa.x, pa.y);
    const [bx, by] = project(pb.x, pb.y);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  ctx.fillStyle = "oklch(0.95 0.10 60)";
  for (const lm of frame.landmarks) {
    if ((lm.visibility ?? 0) < 0.3) continue;
    const [x, y] = project(lm.x, lm.y);
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}
