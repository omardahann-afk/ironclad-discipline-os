// IRONCLAD post-workout report.
// Pure logic: collects session signals (exercises, sets, form issues, duration)
// and generates a structured coach-style summary. Persists to localStorage so
// users can review past sessions without a backend round-trip.

import type { ExerciseType } from "./exerciseAwareness";

export type ReportMode = "auto" | "manual";

// One captured form issue from the live vision layer (or coaching cue trigger).
export type ReportIssue = {
  code: string;
  message: string;
  exercise: string;
  count: number;
};

// One exercise as performed during the session.
export type ReportExercise = {
  name: string;
  type: ExerciseType;
  setsCompleted: number;
  setsPlanned?: number;
  repsLogged?: number; // total reps (vision-counted) when available
  repsTarget?: string; // e.g. "8-12"
  durationSec: number;
  visionUsed: boolean;
};

export type WorkoutReport = {
  id: string;
  mode: ReportMode;
  title: string; // session label
  startedAt: number; // ms since epoch
  endedAt: number;
  durationSec: number;
  exercises: ReportExercise[];
  issues: ReportIssue[]; // aggregated across the whole session
  highlights: string[]; // things that went well
  corrections: string[]; // things to fix
  topImprovements: string[]; // 1-3 priority focuses for next time
  nextFocus: string; // one-line directive for next session
  confidenceNote?: string; // when vision wasn't really active
};

// ---------- LIVE BUILDER ----------
// Lightweight stateful collector — Live screens push events into it during the
// session, then call .finalize() to produce a saved WorkoutReport.

export type ReportBuilder = {
  startExercise: (name: string, type: ExerciseType, plannedSets?: number, repsTarget?: string) => void;
  logSet: (reps?: number) => void;
  logIssue: (code: string, message: string) => void;
  markVisionUsed: () => void;
  finalize: (opts: { title: string; mode: ReportMode }) => WorkoutReport;
};

export function createReportBuilder(): ReportBuilder {
  type ActiveEx = ReportExercise & { startedAt: number };
  const startedAt = Date.now();
  const exercises: ActiveEx[] = [];
  const issuesByKey = new Map<string, ReportIssue>(); // key = `${exercise}|${code}`
  let active: ActiveEx | null = null;
  let visionUsed = false;

  const closeActive = () => {
    if (!active) return;
    active.durationSec = Math.max(0, Math.round((Date.now() - active.startedAt) / 1000));
    exercises.push(active);
    active = null;
  };

  return {
    startExercise(name, type, plannedSets, repsTarget) {
      // Closing the previous exercise locks its duration.
      closeActive();
      active = {
        name,
        type,
        setsCompleted: 0,
        setsPlanned: plannedSets,
        repsTarget,
        repsLogged: 0,
        durationSec: 0,
        visionUsed: false,
        startedAt: Date.now(),
      };
    },
    logSet(reps) {
      if (!active) return;
      active.setsCompleted += 1;
      if (typeof reps === "number" && reps > 0) {
        active.repsLogged = (active.repsLogged ?? 0) + reps;
      }
    },
    logIssue(code, message) {
      const exName = active?.name ?? "Session";
      const key = `${exName}|${code}`;
      const prev = issuesByKey.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        issuesByKey.set(key, { code, message, exercise: exName, count: 1 });
      }
    },
    markVisionUsed() {
      visionUsed = true;
      if (active) active.visionUsed = true;
    },
    finalize({ title, mode }) {
      closeActive();
      const endedAt = Date.now();
      const durationSec = Math.max(1, Math.round((endedAt - startedAt) / 1000));
      const issues = Array.from(issuesByKey.values()).sort((a, b) => b.count - a.count);

      const { highlights, corrections, topImprovements, nextFocus, confidenceNote } =
        synthesizeCoachNotes({ exercises, issues, durationSec, visionUsed });

      return {
        id: makeId(),
        mode,
        title,
        startedAt,
        endedAt,
        durationSec,
        exercises: exercises.map(({ startedAt: _s, ...rest }) => rest),
        issues,
        highlights,
        corrections,
        topImprovements,
        nextFocus,
        confidenceNote,
      };
    },
  };
}

// ---------- COACH NOTE SYNTHESIS ----------

function synthesizeCoachNotes(input: {
  exercises: ReportExercise[];
  issues: ReportIssue[];
  durationSec: number;
  visionUsed: boolean;
}): Pick<WorkoutReport, "highlights" | "corrections" | "topImprovements" | "nextFocus" | "confidenceNote"> {
  const { exercises, issues, durationSec, visionUsed } = input;
  const highlights: string[] = [];
  const corrections: string[] = [];

  const totalSets = exercises.reduce((s, e) => s + e.setsCompleted, 0);
  const completedAllPlanned = exercises.every(
    (e) => e.setsPlanned == null || e.setsCompleted >= e.setsPlanned,
  );

  // ---- HIGHLIGHTS ----
  if (totalSets >= 12) highlights.push(`High volume session — ${totalSets} sets logged.`);
  else if (totalSets >= 6) highlights.push(`Solid session — ${totalSets} sets completed.`);
  if (completedAllPlanned && exercises.some((e) => e.setsPlanned != null)) {
    highlights.push("Hit every planned set. No skipping.");
  }
  if (durationSec >= 25 * 60) highlights.push(`${Math.round(durationSec / 60)} minutes of work. Time on task held.`);
  // Per-exercise wins when vision is active and no issues
  for (const ex of exercises) {
    if (ex.visionUsed && !issues.some((i) => i.exercise === ex.name)) {
      highlights.push(`Clean form on ${ex.name}.`);
    }
  }
  if (highlights.length === 0) {
    highlights.push("You showed up and ran the session. That's the line.");
  }

  // ---- CORRECTIONS ----
  for (const i of issues.slice(0, 5)) {
    corrections.push(`${i.exercise}: ${humanizeIssue(i)}`);
  }

  // ---- TOP IMPROVEMENTS (1-3) ----
  const topImprovements: string[] = [];
  for (const i of issues.slice(0, 3)) {
    topImprovements.push(improvementFromIssue(i));
  }
  // If no issues but exercises exist, give a generic next-step
  if (topImprovements.length === 0 && exercises.length) {
    topImprovements.push("Add weight or reps next session — progression beats perfection.");
  }

  // ---- NEXT FOCUS ----
  let nextFocus = "Show up tomorrow. Run it again.";
  if (issues[0]) {
    nextFocus = `Fix ${shortIssueLabel(issues[0])} on ${issues[0].exercise} first.`;
  } else if (totalSets >= 12) {
    nextFocus = "Push intensity — add load or shorten rest.";
  } else if (exercises.length) {
    nextFocus = "More volume next time. Add a set across the board.";
  }

  // ---- CONFIDENCE NOTE ----
  let confidenceNote: string | undefined;
  if (!visionUsed) {
    confidenceNote =
      "Form analysis was limited — camera vision wasn't active. Notes are based on session structure, not movement.";
  }

  return { highlights, corrections, topImprovements, nextFocus, confidenceNote };
}

function humanizeIssue(i: ReportIssue): string {
  const tail = i.count > 1 ? ` (×${i.count})` : "";
  return `${i.message}${tail}`;
}

function shortIssueLabel(i: ReportIssue): string {
  switch (i.code) {
    case "shallow":
    case "shallow_knee":
      return "depth";
    case "chest_forward":
      return "chest collapse";
    case "hip_shoot":
      return "hip shoot";
    case "elbow_flare":
      return "elbow flare";
    case "bar_drift":
      return "bar path";
    case "layback":
      return "torso layback";
    case "hip_sag":
      return "hip sag";
    case "shallow_pushup":
      return "rep depth";
    default:
      return "form";
  }
}

function improvementFromIssue(i: ReportIssue): string {
  switch (i.code) {
    case "shallow":
    case "shallow_knee":
      return "Squat depth was inconsistent. Pause at parallel for one second next session.";
    case "chest_forward":
      return "Chest collapsed under load. Cue: lift chest, brace harder.";
    case "hip_shoot":
      return "Hips rose before the bar. Drive chest and hips together off the floor.";
    case "elbow_flare":
      return "Elbow flare on press. Keep elbows tucked closer to torso.";
    case "bar_drift":
      return "Bar path drifted. Press straight up — film yourself next session.";
    case "layback":
      return "Excessive layback overhead. Brace abs and squeeze glutes hard.";
    case "hip_sag":
      return "Hips sagged on push-ups. Tighten core, don't break the line.";
    case "shallow_pushup":
      return "Push-up range was short. Chest must touch the floor.";
    default:
      return `Work on ${i.exercise}: ${i.message}`;
  }
}

// ---------- HISTORY (localStorage, scoped per signed-in user) ----------

import { supabase } from "../integrations/supabase/client";

const HISTORY_BASE = "ironclad:livecoach:reports";
const LATEST_KEY = "ironclad:livecoach:latest-report-id";
const ACTIVE_USER_KEY = "ironclad:livecoach:active-user";
const HISTORY_LIMIT = 50;

// Cache the active user id to keep listReports/getReport synchronous
// (called inside React render paths).
let activeUserId: string | null = null;

function readCachedUserId(): string | null {
  if (activeUserId) return activeUserId;
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACTIVE_USER_KEY);
    if (raw) {
      activeUserId = raw;
      return raw;
    }
  } catch {
    // ignore
  }
  return null;
}

function historyKey(): string {
  const uid = readCachedUserId();
  return uid ? `${HISTORY_BASE}:${uid}` : `${HISTORY_BASE}:anon`;
}

// Initialize and keep the active user id fresh. Called once on module load
// and again whenever auth state changes — keeps reports scoped per user.
if (typeof window !== "undefined") {
  supabase.auth.getSession().then(({ data }) => {
    const uid = data.session?.user?.id ?? null;
    if (uid) {
      activeUserId = uid;
      try {
        localStorage.setItem(ACTIVE_USER_KEY, uid);
      } catch {
        // ignore
      }
    }
  });
  supabase.auth.onAuthStateChange((_evt, session) => {
    const uid = session?.user?.id ?? null;
    activeUserId = uid;
    try {
      if (uid) localStorage.setItem(ACTIVE_USER_KEY, uid);
      else localStorage.removeItem(ACTIVE_USER_KEY);
    } catch {
      // ignore
    }
  });
}

export function saveReport(report: WorkoutReport): void {
  if (typeof window === "undefined") return;
  try {
    const all = listReports();
    const next = [report, ...all].slice(0, HISTORY_LIMIT);
    localStorage.setItem(historyKey(), JSON.stringify(next));
    sessionStorage.setItem(LATEST_KEY, report.id);
  } catch {
    // ignore
  }
}

export function listReports(): WorkoutReport[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(historyKey());
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as WorkoutReport[]) : [];
  } catch {
    return [];
  }
}

export function getReport(id: string): WorkoutReport | null {
  return listReports().find((r) => r.id === id) ?? null;
}

export function consumeLatestReportId(): string | null {
  if (typeof window === "undefined") return null;
  const id = sessionStorage.getItem(LATEST_KEY);
  if (id) sessionStorage.removeItem(LATEST_KEY);
  return id;
}

export function deleteReport(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const next = listReports().filter((r) => r.id !== id);
    localStorage.setItem(historyKey(), JSON.stringify(next));
  } catch {
    // ignore
  }
}

function makeId(): string {
  return `wr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  if (m < 60) return `${m}m ${r.toString().padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${(m % 60).toString().padStart(2, "0")}m`;
}

export function formatReportDate(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Short, scannable label for the past-sessions list.
// Examples: "Today · 14:32", "Yesterday · 08:10", "Mon · 19:45", "Mar 4"
export function formatRelativeDate(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (diffDays === 0) return `Today · ${time}`;
  if (diffDays === 1) return `Yesterday · ${time}`;
  if (diffDays < 7) {
    const wd = d.toLocaleDateString(undefined, { weekday: "short" });
    return `${wd} · ${time}`;
  }
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// One-line coach summary of a report — used by the history list.
export function reportSummary(r: WorkoutReport): string {
  if (r.nextFocus && r.nextFocus.length <= 90) return r.nextFocus;
  if (r.topImprovements[0]) return r.topImprovements[0];
  if (r.highlights[0]) return r.highlights[0];
  return "Session logged.";
}

// Confidence level used for badging in UI.
// "high" = vision active and >=2 issues or >=8 sets observed
// "medium" = some session structure but limited vision signal
// "low" = no vision and very little data
export function reportConfidence(r: WorkoutReport): "high" | "medium" | "low" {
  const visionUsed = r.exercises.some((e) => e.visionUsed);
  const totalSets = r.exercises.reduce((s, e) => s + e.setsCompleted, 0);
  if (visionUsed && (r.issues.length >= 1 || totalSets >= 6)) return "high";
  if (visionUsed || totalSets >= 4) return "medium";
  return "low";
}
