// IRONCLAD pose detection engine.
// Wraps MediaPipe Tasks Vision PoseLandmarker, running on a <video> element
// at a throttled FPS to keep mobile performance smooth.
//
// All detection runs client-side. The wasm + model are loaded from the
// public CDN on demand.

import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";

export type PoseLandmark = NormalizedLandmark; // {x,y,z,visibility?}
export type PoseFrame = {
  landmarks: PoseLandmark[]; // 33 keypoints in normalized coords (0..1)
  worldLandmarks: PoseLandmark[]; // metric coords (m), origin at hips
  timestampMs: number;
};

// MediaPipe BlazePose keypoint indices.
export const KP = {
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

// Recommended bone connections for skeleton drawing.
export const POSE_CONNECTIONS: Array<[number, number]> = [
  // torso
  [KP.LEFT_SHOULDER, KP.RIGHT_SHOULDER],
  [KP.LEFT_SHOULDER, KP.LEFT_HIP],
  [KP.RIGHT_SHOULDER, KP.RIGHT_HIP],
  [KP.LEFT_HIP, KP.RIGHT_HIP],
  // left arm
  [KP.LEFT_SHOULDER, KP.LEFT_ELBOW],
  [KP.LEFT_ELBOW, KP.LEFT_WRIST],
  // right arm
  [KP.RIGHT_SHOULDER, KP.RIGHT_ELBOW],
  [KP.RIGHT_ELBOW, KP.RIGHT_WRIST],
  // left leg
  [KP.LEFT_HIP, KP.LEFT_KNEE],
  [KP.LEFT_KNEE, KP.LEFT_ANKLE],
  // right leg
  [KP.RIGHT_HIP, KP.RIGHT_KNEE],
  [KP.RIGHT_KNEE, KP.RIGHT_ANKLE],
];

// Singleton landmarker — heavy load, share across sessions.
let landmarkerPromise: Promise<PoseLandmarker> | null = null;

async function getLandmarker(): Promise<PoseLandmarker> {
  if (landmarkerPromise) return landmarkerPromise;
  landmarkerPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm",
    );
    return PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        // "lite" model: ~3 MB, fast enough on mobile.
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  })();
  return landmarkerPromise;
}

export type PoseEngineHandle = {
  stop: () => void;
};

export type PoseEngineCallbacks = {
  onFrame: (frame: PoseFrame) => void;
  onReady?: () => void;
  onError?: (err: Error) => void;
};

// Start a detection loop on a <video> element. Returns a stop handle.
// Targets ~15 FPS to balance accuracy and battery on mobile.
export function startPoseEngine(
  video: HTMLVideoElement,
  callbacks: PoseEngineCallbacks,
  opts: { fps?: number } = {},
): PoseEngineHandle {
  const fps = opts.fps ?? 15;
  const minIntervalMs = 1000 / fps;

  let stopped = false;
  let lastTs = -1;
  let lastFrameMs = 0;
  let rafId = 0;
  let landmarker: PoseLandmarker | null = null;

  (async () => {
    try {
      landmarker = await getLandmarker();
      if (stopped) return;
      callbacks.onReady?.();
      const tick = () => {
        if (stopped) return;
        rafId = requestAnimationFrame(tick);
        const now = performance.now();
        if (now - lastFrameMs < minIntervalMs) return;
        if (
          video.readyState < 2 ||
          video.videoWidth === 0 ||
          video.videoHeight === 0
        )
          return;
        lastFrameMs = now;
        // MediaPipe demands strictly increasing timestamps.
        const ts = Math.max(lastTs + 1, Math.round(now));
        lastTs = ts;
        try {
          const result: PoseLandmarkerResult = landmarker!.detectForVideo(
            video,
            ts,
          );
          const lm = result.landmarks?.[0];
          const wlm = result.worldLandmarks?.[0];
          if (lm && wlm) {
            callbacks.onFrame({
              landmarks: lm,
              worldLandmarks: wlm,
              timestampMs: ts,
            });
          }
        } catch (e) {
          // detectForVideo can throw if the GPU context drops; swallow & continue.
          // eslint-disable-next-line no-console
          console.warn("pose detect error", e);
        }
      };
      rafId = requestAnimationFrame(tick);
    } catch (err) {
      callbacks.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  })();

  return {
    stop: () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
    },
  };
}

// ---- Geometry helpers ----

export function angleDeg(a: PoseLandmark, b: PoseLandmark, c: PoseLandmark): number {
  // Angle at vertex b between segments b->a and b->c.
  const v1x = a.x - b.x,
    v1y = a.y - b.y;
  const v2x = c.x - b.x,
    v2y = c.y - b.y;
  const dot = v1x * v2x + v1y * v2y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 === 0 || m2 === 0) return 0;
  const cos = Math.max(-1, Math.min(1, dot / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function midpoint(a: PoseLandmark, b: PoseLandmark): PoseLandmark {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: ((a.z ?? 0) + (b.z ?? 0)) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
  };
}

export function avgVisibility(lms: PoseLandmark[], idxs: number[]): number {
  let sum = 0;
  let n = 0;
  for (const i of idxs) {
    const v = lms[i]?.visibility;
    if (v != null) {
      sum += v;
      n++;
    }
  }
  return n ? sum / n : 0;
}
