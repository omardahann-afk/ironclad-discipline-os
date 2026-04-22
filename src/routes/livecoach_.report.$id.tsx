import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Clock,
  Dumbbell,
  Eye,
  Flame,
  Target,
  Trash2,
  TrendingUp,
  X,
  Camera,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react";
import {
  deleteReport,
  formatDuration,
  formatReportDate,
  getReport,
  reportConfidence,
  type WorkoutReport,
} from "../lib/workoutReport";

export const Route = createFileRoute("/livecoach_/report/$id")({
  head: () => ({
    meta: [
      { title: "Workout Report — IRONCLAD" },
      { name: "description", content: "Post-session coaching report." },
    ],
  }),
  component: ReportPage,
});

function ReportPage() {
  const { id } = useParams({ from: "/livecoach/report/$id" });
  const navigate = useNavigate();
  const [report, setReport] = useState<WorkoutReport | null | "loading">("loading");

  // Auth-aware load: per-user storage key is hydrated asynchronously.
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (alive) setReport(getReport(id));
    };
    import("../integrations/supabase/client").then(({ supabase }) => {
      supabase.auth.getSession().then(() => refresh());
      supabase.auth.onAuthStateChange(() => refresh());
    });
  }, [id]);

  if (report === "loading") return null;

  if (!report) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 text-center gap-3">
        <div className="text-stencil text-xs text-muted-foreground tracking-[0.2em]">
          REPORT NOT FOUND
        </div>
        <p className="text-mono text-xs text-muted-foreground max-w-xs">
          This session report is no longer available.
        </p>
        <Link
          to="/livecoach/reports"
          className="mt-3 px-5 py-2.5 rounded-lg text-stencil text-[11px] tracking-[0.18em]"
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          PAST SESSIONS
        </Link>
      </div>
    );
  }

  const handleDelete = () => {
    deleteReport(report.id);
    navigate({ to: "/livecoach/reports" });
  };

  const totalSets = report.exercises.reduce((s, e) => s + e.setsCompleted, 0);
  const totalReps = report.exercises.reduce((s, e) => s + (e.repsLogged ?? 0), 0);
  const confidence = reportConfidence(report);

  return (
    <div className="min-h-dvh" style={{ background: "oklch(0.09 0.005 270)" }}>
      {/* Header */}
      <header
        className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 grid grid-cols-3 items-center"
        style={{ borderBottom: "1px solid oklch(0.20 0.01 270)" }}
      >
        <Link
          to="/livecoach/reports"
          className="w-9 h-9 rounded-full flex items-center justify-center justify-self-start active:scale-95 transition"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
          aria-label="Back"
        >
          <ArrowLeft size={16} />
        </Link>
        <div
          className="text-stencil text-[10px] tracking-[0.2em] text-center"
          style={{ color: "var(--color-ember)" }}
        >
          DEBRIEF
        </div>
        <Link
          to="/home"
          className="w-9 h-9 rounded-full flex items-center justify-center justify-self-end active:scale-95 transition"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
          aria-label="Close"
        >
          <X size={16} />
        </Link>
      </header>

      <main className="px-4 py-5 space-y-4 max-w-xl mx-auto">
        {/* HERO — workout summary */}
        <section
          className="relative rounded-[22px] p-5 overflow-hidden"
          style={{
            background:
              "linear-gradient(140deg, oklch(0.28 0.10 50) 0%, oklch(0.16 0.02 60) 45%, oklch(0.12 0.008 270) 100%)",
            border: "1px solid oklch(0.62 0.20 45 / 0.55)",
            boxShadow: "0 24px 50px -22px oklch(0.62 0.22 40 / 0.5)",
          }}
        >
          <div
            className="absolute -right-16 -top-16 w-52 h-52 rounded-full opacity-50 pointer-events-none"
            style={{
              background:
                "radial-gradient(circle, oklch(0.78 0.18 55), transparent 65%)",
            }}
          />
          <div className="relative flex items-center justify-between">
            <div
              className="text-stencil text-[9px] tracking-[0.2em] px-2 py-[3px] rounded-full"
              style={
                report.mode === "auto"
                  ? {
                      background:
                        "linear-gradient(180deg, oklch(0.82 0.16 60), oklch(0.62 0.22 40))",
                      color: "oklch(0.13 0.005 270)",
                    }
                  : {
                      background: "oklch(0.20 0.01 270)",
                      color: "oklch(0.85 0.01 270)",
                      border: "1px solid oklch(0.32 0.01 270)",
                    }
              }
            >
              {report.mode === "auto" ? "AUTO · TAILORED" : "MANUAL · FREE FLOW"}
            </div>
            <ConfidenceBadge level={confidence} />
          </div>

          <h1 className="text-display text-[26px] mt-3 leading-[1.1] relative">
            {report.title}
          </h1>
          <div className="text-mono text-[11px] text-muted-foreground mt-1 relative">
            {formatReportDate(report.startedAt)}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 relative">
            <Stat icon={Clock} label="DURATION" value={formatDuration(report.durationSec)} />
            <Stat icon={Dumbbell} label="SETS" value={String(totalSets)} />
            <Stat icon={Flame} label="REPS" value={totalReps > 0 ? String(totalReps) : "—"} />
          </div>
        </section>

        {/* NEXT FOCUS — sharp directive */}
        <section
          className="rounded-2xl p-5"
          style={{
            background: "oklch(0.14 0.008 270)",
            border: "1px solid oklch(0.62 0.22 40 / 0.55)",
            boxShadow: "inset 0 1px 0 oklch(0.62 0.22 40 / 0.15)",
          }}
        >
          <div className="flex items-center gap-2">
            <Target size={14} style={{ color: "var(--color-ember)" }} />
            <div
              className="text-stencil text-[10px] tracking-[0.2em]"
              style={{ color: "var(--color-ember)" }}
            >
              NEXT FOCUS
            </div>
          </div>
          <div className="text-display text-[19px] mt-2 leading-[1.25]">
            {report.nextFocus}
          </div>
        </section>

        {/* TOP IMPROVEMENTS — most actionable */}
        {report.topImprovements.length > 0 && (
          <Section title="Top Improvements" icon={TrendingUp} accent="ember">
            <ol className="space-y-2.5">
              {report.topImprovements.map((t, i) => (
                <li key={i} className="flex gap-3">
                  <div
                    className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-stencil text-[10px]"
                    style={{
                      background: "oklch(0.62 0.22 40 / 0.18)",
                      color: "var(--color-ember)",
                      border: "1px solid oklch(0.62 0.22 40 / 0.4)",
                    }}
                  >
                    {i + 1}
                  </div>
                  <span className="text-mono text-[12px] leading-snug pt-0.5">{t}</span>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {/* MISTAKES / CORRECTIONS */}
        {report.corrections.length > 0 && (
          <Section title="Mistakes & Issues" icon={ShieldAlert} accent="ember">
            <ul className="space-y-2.5">
              {report.corrections.map((c, i) => (
                <li
                  key={i}
                  className="text-mono text-[12px] leading-snug flex gap-2.5"
                >
                  <span
                    className="shrink-0 w-1 rounded-full mt-1"
                    style={{ background: "var(--color-ember)" }}
                  />
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* HIGHLIGHTS */}
        {report.highlights.length > 0 && (
          <Section title="What Went Well" icon={CheckCircle2} accent="green">
            <ul className="space-y-2">
              {report.highlights.map((h, i) => (
                <li key={i} className="text-mono text-[12px] leading-snug flex gap-2.5">
                  <CheckCircle2
                    size={11}
                    className="shrink-0 mt-1"
                    style={{ color: "oklch(0.75 0.18 145)" }}
                  />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* EXERCISES BREAKDOWN */}
        {report.exercises.length > 0 && (
          <Section title="Exercises Completed" icon={Dumbbell}>
            <div className="space-y-2">
              {report.exercises.map((ex, i) => (
                <div
                  key={i}
                  className="rounded-xl p-3"
                  style={{
                    background: "oklch(0.115 0.006 270)",
                    border: "1px solid oklch(0.22 0.01 270)",
                  }}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="text-display text-[14px] truncate">{ex.name}</div>
                    <div className="text-mono text-[10px] text-muted-foreground shrink-0 tabular-nums">
                      {formatDuration(ex.durationSec)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <ExBadge>
                      {ex.setsCompleted}
                      {ex.setsPlanned ? `/${ex.setsPlanned}` : ""} sets
                    </ExBadge>
                    {ex.repsLogged ? (
                      <ExBadge>{ex.repsLogged} reps logged</ExBadge>
                    ) : ex.repsTarget ? (
                      <ExBadge muted>target {ex.repsTarget}</ExBadge>
                    ) : null}
                    {ex.visionUsed && (
                      <ExBadge accent>
                        <Camera size={9} className="inline -mt-0.5 mr-1" />
                        vision
                      </ExBadge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* CONFIDENCE NOTE */}
        {report.confidenceNote && (
          <div
            className="rounded-xl px-4 py-3 text-mono text-[10px] text-muted-foreground leading-relaxed flex gap-2"
            style={{
              background: "oklch(0.13 0.006 270)",
              border: "1px dashed oklch(0.30 0.01 270)",
            }}
          >
            <Eye size={12} className="shrink-0 mt-0.5 text-muted-foreground" />
            <span>{report.confidenceNote}</span>
          </div>
        )}

        {/* ACTIONS */}
        <div className="grid grid-cols-2 gap-2 pt-3 pb-[max(env(safe-area-inset-bottom),24px)]">
          <Link
            to="/livecoach"
            className="rounded-xl py-3.5 text-center active:scale-[0.99] transition"
            style={{
              background: "linear-gradient(180deg, oklch(0.82 0.16 60), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
              boxShadow: "0 6px 20px -8px oklch(0.62 0.22 40 / 0.6)",
            }}
          >
            <span className="text-stencil text-[11px] tracking-[0.18em]">TRAIN AGAIN</span>
          </Link>
          <button
            onClick={handleDelete}
            className="rounded-xl py-3.5 flex items-center justify-center gap-1.5 active:scale-[0.99] transition"
            style={{
              background: "oklch(0.16 0.008 270)",
              border: "1px solid oklch(0.30 0.01 270)",
            }}
          >
            <Trash2 size={12} className="text-muted-foreground" />
            <span className="text-stencil text-[10px] text-muted-foreground tracking-[0.18em]">
              DELETE
            </span>
          </button>
        </div>
      </main>
    </div>
  );
}

function ConfidenceBadge({ level }: { level: "high" | "medium" | "low" }) {
  const map = {
    high: { label: "HIGH CONFIDENCE", color: "oklch(0.75 0.18 145)" },
    medium: { label: "PARTIAL ANALYSIS", color: "oklch(0.78 0.16 75)" },
    low: { label: "LIMITED DATA", color: "oklch(0.65 0.05 270)" },
  };
  const m = map[level];
  return (
    <div
      className="text-stencil text-[8.5px] tracking-[0.18em] px-2 py-[3px] rounded-full"
      style={{
        background: "oklch(0.10 0.005 270 / 0.55)",
        border: `1px solid ${m.color}`,
        color: m.color,
      }}
    >
      {m.label}
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ size?: number; style?: React.CSSProperties }>;
  label: string;
  value: string;
}) {
  return (
    <div
      className="rounded-xl px-3 py-2.5"
      style={{
        background: "oklch(0.10 0.005 270 / 0.6)",
        border: "1px solid oklch(0.26 0.01 270)",
      }}
    >
      <div className="flex items-center gap-1.5">
        <Icon size={11} style={{ color: "var(--color-ember)" }} />
        <span className="text-stencil text-[9px] text-muted-foreground tracking-[0.15em]">
          {label}
        </span>
      </div>
      <div className="text-display text-[18px] tabular-nums mt-0.5">{value}</div>
    </div>
  );
}

function Section({
  title,
  icon: Icon,
  accent,
  children,
}: {
  title: string;
  icon: React.ComponentType<{ size?: number; style?: React.CSSProperties }>;
  accent?: "ember" | "green";
  children: React.ReactNode;
}) {
  const color =
    accent === "green" ? "oklch(0.75 0.18 145)" : "var(--color-ember)";
  return (
    <section
      className="rounded-2xl p-5"
      style={{
        background: "oklch(0.135 0.006 270)",
        border: "1px solid oklch(0.22 0.01 270)",
      }}
    >
      <div className="flex items-center gap-2 mb-3">
        <Icon size={13} style={{ color }} />
        <div
          className="text-stencil text-[10px] tracking-[0.2em]"
          style={{ color }}
        >
          {title}
        </div>
      </div>
      {children}
    </section>
  );
}

function ExBadge({
  children,
  accent,
  muted,
}: {
  children: React.ReactNode;
  accent?: boolean;
  muted?: boolean;
}) {
  return (
    <span
      className="text-mono text-[10px] px-2 py-0.5 rounded"
      style={
        accent
          ? {
              background: "oklch(0.62 0.22 40 / 0.18)",
              color: "var(--color-ember)",
              border: "1px solid oklch(0.62 0.22 40 / 0.35)",
            }
          : muted
            ? {
                background: "transparent",
                color: "oklch(0.55 0.01 270)",
                border: "1px dashed oklch(0.28 0.01 270)",
              }
            : {
                background: "oklch(0.18 0.008 270)",
                color: "oklch(0.85 0.01 270)",
                border: "1px solid oklch(0.28 0.01 270)",
              }
      }
    >
      {children}
    </span>
  );
}
