// IRONCLAD form analysis + rep counter.
// Stateful per-exercise FSM. Consumes pose frames from poseDetection.ts.
//
// Design goals:
// - cheap: pure math, no allocations in hot path
// - cautious: only emit corrections when confidence is solid
// - exercise-aware: each movement has its own joint focus + rep trigger

import {
  KP,
  angleDeg,
  avgVisibility,
  midpoint,
  type PoseFrame,
  type PoseLandmark,
} from "./poseDetection";
import type { ExerciseType } from "./exerciseAwareness";

export type FormIssue = {
  code: string;
  message: string; // short coaching cue
  severity: "info" | "warn";
};

export type AnalysisResult = {
  reps: number;
  phase: "up" | "down" | "unknown"; // current rep phase
  confidence: number; // 0..1
  qualityOk: boolean; // camera framing OK
  qualityNote?: string; // hint when quality bad
  issues: FormIssue[]; // current issues (sticky for ~1s)
};

type ExerciseFSM = {
  reset: () => void;
  update: (frame: PoseFrame) => AnalysisResult;
};

// Common helpers

function visibilityForRequired(
  lms: PoseLandmark[],
  required: number[],
): number {
  return avgVisibility(lms, required);
}

function checkInFrame(lms: PoseLandmark[], idxs: number[]): boolean {
  for (const i of idxs) {
    const p = lms[i];
    if (!p) return false;
    if (p.x < 0.02 || p.x > 0.98 || p.y < 0.02 || p.y > 0.98) return false;
  }
  return true;
}

// Smoothing helper — exponential moving average.
function ema(prev: number, next: number, alpha = 0.3) {
  return prev * (1 - alpha) + next * alpha;
}

// ---------- SQUAT ----------
// Rep trigger: hip-knee angle (knee flexion). Down = small knee angle, up = large.
// Form checks: depth (hip below knee at bottom), torso lean (chest collapse).
function makeSquatFSM(): ExerciseFSM {
  let phase: AnalysisResult["phase"] = "unknown";
  let reps = 0;
  let smoothedKnee = 170;
  let smoothedTorso = 90;
  let bottomKneeAngle = 180;
  let bottomHipY = 0;
  let bottomKneeY = 0;
  let lastIssues: FormIssue[] = [];
  let issueExpiry = 0;
  const required = [
    KP.LEFT_SHOULDER,
    KP.RIGHT_SHOULDER,
    KP.LEFT_HIP,
    KP.RIGHT_HIP,
    KP.LEFT_KNEE,
    KP.RIGHT_KNEE,
    KP.LEFT_ANKLE,
    KP.RIGHT_ANKLE,
  ];

  return {
    reset() {
      phase = "unknown";
      reps = 0;
      smoothedKnee = 170;
      smoothedTorso = 90;
      lastIssues = [];
    },
    update(frame) {
      const lms = frame.landmarks;
      const conf = visibilityForRequired(lms, required);
      const inFrame = checkInFrame(lms, [
        KP.LEFT_SHOULDER,
        KP.RIGHT_SHOULDER,
        KP.LEFT_HIP,
        KP.RIGHT_HIP,
        KP.LEFT_KNEE,
        KP.RIGHT_KNEE,
        KP.LEFT_ANKLE,
        KP.RIGHT_ANKLE,
      ]);
      const qualityOk = conf > 0.55 && inFrame;
      if (!qualityOk) {
        return {
          reps,
          phase,
          confidence: conf,
          qualityOk: false,
          qualityNote: !inFrame
            ? "Step back. Full body must be in frame."
            : "Low confidence read — adjust camera angle.",
          issues: [],
        };
      }

      // knee flexion average (left+right)
      const lKnee = angleDeg(lms[KP.LEFT_HIP], lms[KP.LEFT_KNEE], lms[KP.LEFT_ANKLE]);
      const rKnee = angleDeg(lms[KP.RIGHT_HIP], lms[KP.RIGHT_KNEE], lms[KP.RIGHT_ANKLE]);
      const knee = (lKnee + rKnee) / 2;
      smoothedKnee = ema(smoothedKnee, knee, 0.4);

      // torso lean: angle between hip→shoulder vector and vertical.
      const hip = midpoint(lms[KP.LEFT_HIP], lms[KP.RIGHT_HIP]);
      const sh = midpoint(lms[KP.LEFT_SHOULDER], lms[KP.RIGHT_SHOULDER]);
      const dx = sh.x - hip.x;
      const dy = sh.y - hip.y; // y grows down in image space
      // angle from vertical (upright torso → 0). Use atan2.
      const torsoFromVertical = Math.abs((Math.atan2(dx, -dy) * 180) / Math.PI);
      smoothedTorso = ema(smoothedTorso, torsoFromVertical, 0.3);

      // FSM
      const DOWN_THRESHOLD = 110; // knee angle entering bottom
      const UP_THRESHOLD = 160; // knee angle reaching top
      const newIssues: FormIssue[] = [];

      if (phase === "unknown") {
        phase = smoothedKnee > UP_THRESHOLD ? "up" : "down";
      } else if (phase === "up" && smoothedKnee < DOWN_THRESHOLD) {
        phase = "down";
        bottomKneeAngle = smoothedKnee;
        bottomHipY = hip.y;
        bottomKneeY = (lms[KP.LEFT_KNEE].y + lms[KP.RIGHT_KNEE].y) / 2;
      } else if (phase === "down") {
        // track bottom
        if (smoothedKnee < bottomKneeAngle) bottomKneeAngle = smoothedKnee;
        if (hip.y > bottomHipY) bottomHipY = hip.y;
        if ((lms[KP.LEFT_KNEE].y + lms[KP.RIGHT_KNEE].y) / 2 > bottomKneeY) {
          bottomKneeY = (lms[KP.LEFT_KNEE].y + lms[KP.RIGHT_KNEE].y) / 2;
        }
        if (smoothedKnee > UP_THRESHOLD) {
          phase = "up";
          reps += 1;
          // Evaluate the rep
          // Depth: hip should pass roughly to knee level. In image coords hip.y >= knee.y means depth reached.
          if (bottomHipY < bottomKneeY - 0.02) {
            newIssues.push({
              code: "shallow",
              message: "Go deeper.",
              severity: "warn",
            });
          }
          // Knee angle threshold: parallel ≈ 90°, deep ≈ 70-80°
          if (bottomKneeAngle > 110) {
            newIssues.push({
              code: "shallow_knee",
              message: "Hit depth.",
              severity: "warn",
            });
          }
          // reset bottom trackers
          bottomKneeAngle = 180;
          bottomHipY = 0;
          bottomKneeY = 0;
        }
      }

      // Continuous form check: torso lean (chest collapse) — only fire warn if active descent
      if (phase === "down" && smoothedTorso > 55) {
        newIssues.push({
          code: "chest_forward",
          message: "Chest up.",
          severity: "warn",
        });
      }

      if (newIssues.length) {
        lastIssues = newIssues;
        issueExpiry = frame.timestampMs + 1500;
      } else if (frame.timestampMs > issueExpiry) {
        lastIssues = [];
      }

      return {
        reps,
        phase,
        confidence: conf,
        qualityOk: true,
        issues: lastIssues,
      };
    },
  };
}

// ---------- DEADLIFT ----------
// Rep trigger: hip vertical position (down at bottom, up at top).
// Form checks: hips rising too early (hips rise faster than shoulders during ascent),
// back angle breaking (torso angle changes rapidly mid-pull).
function makeDeadliftFSM(): ExerciseFSM {
  let phase: AnalysisResult["phase"] = "unknown";
  let reps = 0;
  let lastHipY = 0;
  let lastShY = 0;
  let smoothedHipY = 0;
  let topY = 0.5;
  let bottomY = 0.5;
  let lastIssues: FormIssue[] = [];
  let issueExpiry = 0;
  const required = [
    KP.LEFT_SHOULDER,
    KP.RIGHT_SHOULDER,
    KP.LEFT_HIP,
    KP.RIGHT_HIP,
    KP.LEFT_KNEE,
    KP.RIGHT_KNEE,
  ];

  return {
    reset() {
      phase = "unknown";
      reps = 0;
      lastIssues = [];
    },
    update(frame) {
      const lms = frame.landmarks;
      const conf = visibilityForRequired(lms, required);
      const inFrame = checkInFrame(lms, required);
      const qualityOk = conf > 0.5 && inFrame;
      if (!qualityOk) {
        return {
          reps,
          phase,
          confidence: conf,
          qualityOk: false,
          qualityNote: !inFrame
            ? "Step back. Full body must be in frame."
            : "Low confidence read — adjust camera angle.",
          issues: [],
        };
      }

      const hip = midpoint(lms[KP.LEFT_HIP], lms[KP.RIGHT_HIP]);
      const sh = midpoint(lms[KP.LEFT_SHOULDER], lms[KP.RIGHT_SHOULDER]);
      smoothedHipY = ema(smoothedHipY || hip.y, hip.y, 0.4);

      // calibrate top/bottom on the fly
      if (smoothedHipY < topY) topY = smoothedHipY;
      if (smoothedHipY > bottomY) bottomY = smoothedHipY;
      const range = bottomY - topY;
      const newIssues: FormIssue[] = [];

      if (range > 0.08) {
        const norm = (smoothedHipY - topY) / range; // 0 = top, 1 = bottom
        if (phase === "unknown") {
          phase = norm < 0.4 ? "up" : "down";
        } else if (phase === "down" && norm < 0.25) {
          phase = "up";
          reps += 1;
        } else if (phase === "up" && norm > 0.75) {
          phase = "down";
        }

        // Hips rising early: during ascent, if hip moves up but shoulders barely move
        if (phase === "down" || phase === "up") {
          const hipDelta = lastHipY - hip.y; // positive = moved up
          const shDelta = lastShY - sh.y;
          if (hipDelta > 0.01 && shDelta < hipDelta * 0.4) {
            newIssues.push({
              code: "hip_shoot",
              message: "Hips rising too early. Chest leads.",
              severity: "warn",
            });
          }
        }
      }

      lastHipY = hip.y;
      lastShY = sh.y;

      if (newIssues.length) {
        lastIssues = newIssues;
        issueExpiry = frame.timestampMs + 1500;
      } else if (frame.timestampMs > issueExpiry) {
        lastIssues = [];
      }

      return {
        reps,
        phase,
        confidence: conf,
        qualityOk: true,
        issues: lastIssues,
      };
    },
  };
}

// ---------- BENCH PRESS ----------
// Best detected from front-side angle. Track wrist Y for rep trigger,
// and elbow flare (elbow angle relative to torso).
function makeBenchFSM(): ExerciseFSM {
  let phase: AnalysisResult["phase"] = "unknown";
  let reps = 0;
  let smoothedWristY = 0;
  let topY = 0;
  let bottomY = 1;
  let lastIssues: FormIssue[] = [];
  let issueExpiry = 0;
  const required = [
    KP.LEFT_SHOULDER,
    KP.RIGHT_SHOULDER,
    KP.LEFT_ELBOW,
    KP.RIGHT_ELBOW,
    KP.LEFT_WRIST,
    KP.RIGHT_WRIST,
  ];

  return {
    reset() {
      phase = "unknown";
      reps = 0;
      lastIssues = [];
    },
    update(frame) {
      const lms = frame.landmarks;
      const conf = visibilityForRequired(lms, required);
      const inFrame = checkInFrame(lms, required);
      const qualityOk = conf > 0.5 && inFrame;
      if (!qualityOk) {
        return {
          reps,
          phase,
          confidence: conf,
          qualityOk: false,
          qualityNote: !inFrame
            ? "Reframe. Bar path and arms must be visible."
            : "Low confidence read — adjust camera angle.",
          issues: [],
        };
      }

      const wristY = (lms[KP.LEFT_WRIST].y + lms[KP.RIGHT_WRIST].y) / 2;
      smoothedWristY = ema(smoothedWristY || wristY, wristY, 0.4);
      // For bench (lying down, side view) "up" = wrists farther from chest = smaller y in image,
      // depending on camera angle. We auto-calibrate.
      if (smoothedWristY < topY || topY === 0) topY = smoothedWristY;
      if (smoothedWristY > bottomY || bottomY === 1) bottomY = smoothedWristY;
      const range = bottomY - topY;
      const newIssues: FormIssue[] = [];

      if (range > 0.05) {
        const norm = (smoothedWristY - topY) / range;
        if (phase === "unknown") phase = norm < 0.4 ? "up" : "down";
        else if (phase === "down" && norm < 0.25) {
          phase = "up";
          reps += 1;
        } else if (phase === "up" && norm > 0.75) phase = "down";
      }

      // Elbow flare: angle at shoulder between hip→shoulder and shoulder→elbow.
      // If elbows out wide (>~80°) at the bottom → flare warning.
      if (phase === "down") {
        const lFlare = angleDeg(lms[KP.LEFT_HIP], lms[KP.LEFT_SHOULDER], lms[KP.LEFT_ELBOW]);
        const rFlare = angleDeg(lms[KP.RIGHT_HIP], lms[KP.RIGHT_SHOULDER], lms[KP.RIGHT_ELBOW]);
        const flare = Math.max(lFlare, rFlare);
        if (flare > 85) {
          newIssues.push({
            code: "elbow_flare",
            message: "Elbows in. Stop the flare.",
            severity: "warn",
          });
        }
      }

      // Bar path drift: wrist x asymmetry between left and right.
      const dxL = Math.abs(lms[KP.LEFT_WRIST].x - lms[KP.LEFT_SHOULDER].x);
      const dxR = Math.abs(lms[KP.RIGHT_WRIST].x - lms[KP.RIGHT_SHOULDER].x);
      if (Math.abs(dxL - dxR) > 0.08) {
        newIssues.push({
          code: "bar_drift",
          message: "Bar path is drifting. Even press.",
          severity: "warn",
        });
      }

      if (newIssues.length) {
        lastIssues = newIssues;
        issueExpiry = frame.timestampMs + 1500;
      } else if (frame.timestampMs > issueExpiry) {
        lastIssues = [];
      }

      return {
        reps,
        phase,
        confidence: conf,
        qualityOk: true,
        issues: lastIssues,
      };
    },
  };
}

// ---------- OVERHEAD PRESS ----------
// Rep trigger: wrist y above shoulder y at lockout.
// Form checks: bar path drift (wrist x relative to shoulder x), torso layback (shoulder behind hip).
function makeOverheadFSM(): ExerciseFSM {
  let phase: AnalysisResult["phase"] = "unknown";
  let reps = 0;
  let smoothedDelta = 0; // shoulderY - wristY (positive = wrist above shoulder)
  let lastIssues: FormIssue[] = [];
  let issueExpiry = 0;
  const required = [
    KP.LEFT_SHOULDER,
    KP.RIGHT_SHOULDER,
    KP.LEFT_ELBOW,
    KP.RIGHT_ELBOW,
    KP.LEFT_WRIST,
    KP.RIGHT_WRIST,
    KP.LEFT_HIP,
    KP.RIGHT_HIP,
  ];

  return {
    reset() {
      phase = "unknown";
      reps = 0;
      lastIssues = [];
    },
    update(frame) {
      const lms = frame.landmarks;
      const conf = visibilityForRequired(lms, required);
      const inFrame = checkInFrame(lms, required);
      const qualityOk = conf > 0.5 && inFrame;
      if (!qualityOk) {
        return {
          reps,
          phase,
          confidence: conf,
          qualityOk: false,
          qualityNote: !inFrame
            ? "Step back. Bar path and torso must be visible."
            : "Low confidence read — adjust camera angle.",
          issues: [],
        };
      }

      const sh = midpoint(lms[KP.LEFT_SHOULDER], lms[KP.RIGHT_SHOULDER]);
      const wr = midpoint(lms[KP.LEFT_WRIST], lms[KP.RIGHT_WRIST]);
      const delta = sh.y - wr.y; // >0 wrist above shoulder
      smoothedDelta = ema(smoothedDelta, delta, 0.4);

      const newIssues: FormIssue[] = [];

      if (phase === "unknown") {
        phase = smoothedDelta > 0.1 ? "up" : "down";
      } else if (phase === "down" && smoothedDelta > 0.12) {
        phase = "up";
        reps += 1;
      } else if (phase === "up" && smoothedDelta < 0.02) {
        phase = "down";
      }

      // Bar path drift: wrist x should track shoulder x within tolerance
      const drift = Math.abs(wr.x - sh.x);
      if (drift > 0.07) {
        newIssues.push({
          code: "bar_drift",
          message: "Bar path drifting. Press straight up.",
          severity: "warn",
        });
      }

      // Layback: shoulder significantly behind hip
      const hip = midpoint(lms[KP.LEFT_HIP], lms[KP.RIGHT_HIP]);
      if (sh.x - hip.x < -0.08) {
        newIssues.push({
          code: "layback",
          message: "Brace the core. No layback.",
          severity: "warn",
        });
      }

      if (newIssues.length) {
        lastIssues = newIssues;
        issueExpiry = frame.timestampMs + 1500;
      } else if (frame.timestampMs > issueExpiry) {
        lastIssues = [];
      }

      return {
        reps,
        phase,
        confidence: conf,
        qualityOk: true,
        issues: lastIssues,
      };
    },
  };
}

// ---------- PUSH-UP ----------
// Rep trigger: elbow angle (extended at top, flexed at bottom).
// Form checks: hips sagging (hip below shoulder-ankle line), shallow reps (elbow angle never < 100°).
function makePushupFSM(): ExerciseFSM {
  let phase: AnalysisResult["phase"] = "unknown";
  let reps = 0;
  let smoothedElbow = 170;
  let bottomElbow = 180;
  let lastIssues: FormIssue[] = [];
  let issueExpiry = 0;
  const required = [
    KP.LEFT_SHOULDER,
    KP.RIGHT_SHOULDER,
    KP.LEFT_ELBOW,
    KP.RIGHT_ELBOW,
    KP.LEFT_WRIST,
    KP.RIGHT_WRIST,
    KP.LEFT_HIP,
    KP.RIGHT_HIP,
    KP.LEFT_ANKLE,
    KP.RIGHT_ANKLE,
  ];

  return {
    reset() {
      phase = "unknown";
      reps = 0;
      lastIssues = [];
    },
    update(frame) {
      const lms = frame.landmarks;
      const conf = visibilityForRequired(lms, required);
      const inFrame = checkInFrame(lms, required);
      const qualityOk = conf > 0.5 && inFrame;
      if (!qualityOk) {
        return {
          reps,
          phase,
          confidence: conf,
          qualityOk: false,
          qualityNote: !inFrame
            ? "Reframe. Full body should be visible from the side."
            : "Low confidence read — adjust camera angle.",
          issues: [],
        };
      }

      const lElbow = angleDeg(lms[KP.LEFT_SHOULDER], lms[KP.LEFT_ELBOW], lms[KP.LEFT_WRIST]);
      const rElbow = angleDeg(lms[KP.RIGHT_SHOULDER], lms[KP.RIGHT_ELBOW], lms[KP.RIGHT_WRIST]);
      const elbow = (lElbow + rElbow) / 2;
      smoothedElbow = ema(smoothedElbow, elbow, 0.4);

      const newIssues: FormIssue[] = [];

      if (phase === "unknown") {
        phase = smoothedElbow > 150 ? "up" : "down";
      } else if (phase === "up" && smoothedElbow < 110) {
        phase = "down";
        bottomElbow = smoothedElbow;
      } else if (phase === "down") {
        if (smoothedElbow < bottomElbow) bottomElbow = smoothedElbow;
        if (smoothedElbow > 150) {
          phase = "up";
          reps += 1;
          if (bottomElbow > 100) {
            newIssues.push({
              code: "shallow",
              message: "Deeper. Chest closer to the floor.",
              severity: "warn",
            });
          }
          bottomElbow = 180;
        }
      }

      // Hip sag: hip should sit on the shoulder→ankle line.
      const sh = midpoint(lms[KP.LEFT_SHOULDER], lms[KP.RIGHT_SHOULDER]);
      const an = midpoint(lms[KP.LEFT_ANKLE], lms[KP.RIGHT_ANKLE]);
      const hip = midpoint(lms[KP.LEFT_HIP], lms[KP.RIGHT_HIP]);
      // expected hip y on line from sh to an at hip's x:
      const t = (hip.x - sh.x) / Math.max(1e-6, an.x - sh.x);
      const expectedY = sh.y + t * (an.y - sh.y);
      if (hip.y - expectedY > 0.04) {
        newIssues.push({
          code: "hip_sag",
          message: "Hips up. Lock the core.",
          severity: "warn",
        });
      }

      if (newIssues.length) {
        lastIssues = newIssues;
        issueExpiry = frame.timestampMs + 1500;
      } else if (frame.timestampMs > issueExpiry) {
        lastIssues = [];
      }

      return {
        reps,
        phase,
        confidence: conf,
        qualityOk: true,
        issues: lastIssues,
      };
    },
  };
}

// ---------- IDLE / UNSUPPORTED ----------
function makeIdleFSM(): ExerciseFSM {
  return {
    reset() {},
    update(frame) {
      return {
        reps: 0,
        phase: "unknown",
        confidence: avgVisibility(frame.landmarks, [
          KP.LEFT_SHOULDER,
          KP.RIGHT_SHOULDER,
          KP.LEFT_HIP,
          KP.RIGHT_HIP,
        ]),
        qualityOk: true,
        issues: [],
      };
    },
  };
}

export type SupportedExercise = "squat" | "bench" | "deadlift" | "overhead" | "pushup";

export function isSupportedForVision(t: ExerciseType): t is SupportedExercise {
  return t === "squat" || t === "bench" || t === "deadlift" || t === "overhead" || t === "pushup";
}

export function createFormAnalyzer(type: ExerciseType): ExerciseFSM {
  switch (type) {
    case "squat":
      return makeSquatFSM();
    case "deadlift":
      return makeDeadliftFSM();
    case "bench":
      return makeBenchFSM();
    case "overhead":
      return makeOverheadFSM();
    case "pushup":
      return makePushupFSM();
    default:
      return makeIdleFSM();
  }
}
