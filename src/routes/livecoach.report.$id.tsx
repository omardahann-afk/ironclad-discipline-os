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
} from "lucide-react";
import {
  deleteReport,
  formatDuration,
  formatReportDate,
  getReport,
  type WorkoutReport,
} from "../lib/workoutReport";

export const Route = createFileRoute("/livecoach/report/$id")({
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

  useEffect(() => {
    setReport(getReport(id));
  }, [id]);

  if (report === "loading") return null;

  if (!report) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6 text-center gap-3">
        <div className="text-stencil text-xs text-muted-foreground">REPORT NOT FOUND</div>
        <p className="text-mono text-xs text-muted-foreground max-w-xs">
          This session report is no longer available.
        </p>
        <Link
          to="/livecoach/reports"
          className="mt-3 px-5 py-2.5 rounded-lg text-mono text-[11px]"
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          VIEW PAST SESSIONS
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

  return (
    <div className="min-h-dvh" style={{ background: "oklch(0.10 0.005 270)" }}>
      {/* Header */}
      <header
        className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center justify-between"
        style={{ borderBottom: "1px solid oklch(0.22 0.01 270)" }}
      >
        <Link
          to="/livecoach/reports"
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
        >
          <ArrowLeft size={16} />
        </Link>
        <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          POST-SESSION REPORT
        </div>
        <Link
          to="/home"
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
        >
          <X size={16} />
        </Link>
      </header>

      <main className="px-4 py-5 space-y-4 max-w-xl mx-auto">
        {/* Hero summary */}
        <section
          className="rounded-2xl p-5"
          style={{
            background:
              "linear-gradient(135deg, oklch(0.22 0.06 50) 0%, oklch(0.14 0.01 270) 75%)",
            border: "1px solid oklch(0.55 0.18 40 / 0.5)",
          }}
        >
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            {report.mode === "auto" ? "AUTO · TAILORED" : "MANUAL · FREE FLOW"}
          </div>
          <h1 className="text-display text-2xl mt-1 leading-tight">{report.title}</h1>
          <div className="text-mono text-[11px] text-muted-foreground mt-1">
            {formatReportDate(report.startedAt)}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            <Stat icon={Clock} label="DURATION" value={formatDuration(report.durationSec)} />
            <Stat icon={Dumbbell} label="SETS" value={String(totalSets)} />
            <Stat icon={Flame} label="REPS" value={totalReps > 0 ? String(totalReps) : "—"} />
          </div>
        </section>

        {/* Next focus — sharp directive */}
        <section
          className="rounded-2xl p-5"
          style={{
            background: "oklch(0.16 0.008 270)",
            border: "1px solid oklch(0.62 0.22 40 / 0.5)",
          }}
        >
          <div className="flex items-center gap-2">
            <Target size={14} style={{ color: "var(--color-ember)" }} />
            <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
              NEXT FOCUS
            </div>
          </div>
          <div className="text-display text-lg mt-2 leading-snug">{report.nextFocus}</div>
        </section>

        {/* Highlights */}
        {report.highlights.length > 0 && (
          <Section title="What Went Well" icon={TrendingUp} accent="green">
            <ul className="space-y-2">
              {report.highlights.map((h, i) => (
                <li key={i} className="text-mono text-[12px] leading-snug flex gap-2">
                  <span style={{ color: "oklch(0.75 0.18 145)" }}>·</span>
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* Corrections */}
        {report.corrections.length > 0 && (
          <Section title="Mistakes & Issues" icon={Eye} accent="ember">
            <ul className="space-y-2">
              {report.corrections.map((c, i) => (
                <li key={i} className="text-mono text-[12px] leading-snug flex gap-2">
                  <span style={{ color: "var(--color-ember)" }}>·</span>
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* Top improvements */}
        {report.topImprovements.length > 0 && (
          <Section title="Top Improvements" icon={TrendingUp} accent="ember">
            <ol className="space-y-2">
              {report.topImprovements.map((t, i) => (
                <li key={i} className="text-mono text-[12px] leading-snug flex gap-2">
                  <span
                    className="text-stencil text-[10px] shrink-0"
                    style={{ color: "var(--color-ember)" }}
                  >
                    {i + 1}.
                  </span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {/* Exercises */}
        {report.exercises.length > 0 && (
          <Section title="Exercises Completed" icon={Dumbbell}>
            <div className="space-y-2">
              {report.exercises.map((ex, i) => (
                <div
                  key={i}
                  className="rounded-xl p-3"
                  style={{
                    background: "oklch(0.13 0.006 270)",
                    border: "1px solid oklch(0.24 0.01 270)",
                  }}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="text-display text-sm truncate">{ex.name}</div>
                    <div className="text-mono text-[10px] text-muted-foreground shrink-0">
                      {formatDuration(ex.durationSec)}
                    </div>
                  </div>
                  <div className="text-mono text-[10px] text-muted-foreground mt-1">
                    {ex.setsCompleted}
                    {ex.setsPlanned ? `/${ex.setsPlanned}` : ""} sets
                    {ex.repsLogged ? ` · ${ex.repsLogged} reps logged` : ""}
                    {ex.visionUsed ? " · vision active" : ""}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        )}

        {/* Confidence note */}
        {report.confidenceNote && (
          <div
            className="rounded-xl px-4 py-3 text-mono text-[10px] text-muted-foreground leading-relaxed"
            style={{
              background: "oklch(0.14 0.006 270)",
              border: "1px dashed oklch(0.30 0.01 270)",
            }}
          >
            {report.confidenceNote}
          </div>
        )}

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 pt-2 pb-[max(env(safe-area-inset-bottom),24px)]">
          <Link
            to="/home"
            className="rounded-xl py-3 text-center"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <span className="text-stencil text-[11px] tracking-wider">CLOSE</span>
          </Link>
          <button
            onClick={handleDelete}
            className="rounded-xl py-3 flex items-center justify-center gap-1.5"
            style={{
              background: "oklch(0.16 0.008 270)",
              border: "1px solid oklch(0.30 0.01 270)",
            }}
          >
            <Trash2 size={12} className="text-muted-foreground" />
            <span className="text-stencil text-[10px] text-muted-foreground">DELETE</span>
          </button>
        </div>
      </main>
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
      className="rounded-xl px-3 py-2"
      style={{
        background: "oklch(0.12 0.006 270 / 0.7)",
        border: "1px solid oklch(0.26 0.01 270)",
      }}
    >
      <div className="flex items-center gap-1.5">
        <Icon size={11} style={{ color: "var(--color-ember)" }} />
        <span className="text-stencil text-[9px] text-muted-foreground">{label}</span>
      </div>
      <div className="text-display text-base tabular-nums mt-0.5">{value}</div>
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
        background: "oklch(0.14 0.006 270)",
        border: "1px solid oklch(0.24 0.01 270)",
      }}
    >
      <div className="flex items-center gap-2 mb-3">
        <Icon size={13} style={{ color }} />
        <div className="text-stencil text-[10px]" style={{ color }}>
          {title}
        </div>
      </div>
      {children}
    </section>
  );
}
