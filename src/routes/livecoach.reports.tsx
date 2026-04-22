import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Clock, Dumbbell, FileText, X, AlertTriangle, ChevronRight } from "lucide-react";
import {
  formatDuration,
  formatRelativeDate,
  listReports,
  reportSummary,
  type WorkoutReport,
} from "../lib/workoutReport";
import { supabase } from "../integrations/supabase/client";
import { AuthGate } from "../components/AuthGate";
import { useFeatureTip } from "../hooks/useTutorial";
import { FeatureIntroSheet } from "../components/tutorial/FeatureIntroSheet";

export const Route = createFileRoute("/livecoach/reports")({
  head: () => ({
    meta: [
      { title: "Past Sessions — IRONCLAD" },
      { name: "description", content: "Review past Live Coach sessions." },
    ],
  }),
  component: () => (
    <AuthGate>
      <ReportsPage />
    </AuthGate>
  ),
});

function ReportsPage() {
  const navigate = useNavigate();
  const [reports, setReports] = useState<WorkoutReport[] | null>(null);
  const reportsTip = useFeatureTip("reports");
  const openReport = (id: string) =>
    reportsTip.guard(() => navigate({ to: "/livecoach/report/$id", params: { id } }));

  // Wait for auth to hydrate before reading reports — the storage key
  // is scoped per signed-in user, so reading too early returns nothing.
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      if (alive) setReports(listReports());
    };
    supabase.auth.getSession().then(() => refresh());
    const { data: sub } = supabase.auth.onAuthStateChange(() => refresh());
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const stats = useMemo(() => {
    if (!reports || reports.length === 0) return null;
    const totalSec = reports.reduce((s, r) => s + r.durationSec, 0);
    const totalSets = reports.reduce(
      (s, r) => s + r.exercises.reduce((a, e) => a + e.setsCompleted, 0),
      0,
    );
    return { count: reports.length, totalSec, totalSets };
  }, [reports]);

  return (
    <div className="min-h-dvh" style={{ background: "oklch(0.09 0.005 270)" }}>
      <header
        className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 grid grid-cols-3 items-center"
        style={{ borderBottom: "1px solid oklch(0.20 0.01 270)" }}
      >
        <button
          onClick={() => navigate({ to: "/livecoach" })}
          className="w-9 h-9 rounded-full flex items-center justify-center justify-self-start active:scale-95 transition"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
          aria-label="Back"
        >
          <ArrowLeft size={16} />
        </button>
        <div className="text-center">
          <div
            className="text-stencil text-[10px] tracking-[0.2em]"
            style={{ color: "var(--color-ember)" }}
          >
            ARCHIVE
          </div>
          <div className="text-display text-sm leading-tight">Past Sessions</div>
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

      <main className="px-4 py-5 max-w-xl mx-auto pb-[max(env(safe-area-inset-bottom),24px)]">
        {reports === null && (
          <div className="text-mono text-[11px] text-muted-foreground text-center py-12">
            Loading…
          </div>
        )}

        {reports && reports.length === 0 && (
          <div className="flex flex-col items-center text-center gap-3 py-16">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center"
              style={{
                background: "oklch(0.16 0.008 270)",
                border: "1px solid oklch(0.30 0.01 270)",
              }}
            >
              <FileText size={24} className="text-muted-foreground" />
            </div>
            <div className="text-display text-base">No sessions yet</div>
            <div className="text-mono text-[11px] text-muted-foreground max-w-[260px]">
              Run a Live Coach session — IRONCLAD will generate a report when you're done.
            </div>
            <Link
              to="/livecoach"
              className="mt-3 px-5 py-3 rounded-xl text-stencil text-[11px] tracking-[0.18em]"
              style={{
                background: "linear-gradient(180deg, oklch(0.82 0.16 60), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
                boxShadow: "0 10px 24px -12px oklch(0.62 0.22 40 / 0.6)",
              }}
            >
              START LIVE COACH
            </Link>
          </div>
        )}

        {reports && reports.length > 0 && (
          <>
            {/* Summary strip */}
            {stats && (
              <div
                className="grid grid-cols-3 gap-2 mb-4 rounded-2xl p-3"
                style={{
                  background: "oklch(0.13 0.006 270)",
                  border: "1px solid oklch(0.24 0.01 270)",
                }}
              >
                <SummaryStat label="SESSIONS" value={String(stats.count)} />
                <SummaryStat label="SETS" value={String(stats.totalSets)} />
                <SummaryStat label="TIME" value={formatDuration(stats.totalSec)} />
              </div>
            )}

            <div className="space-y-2">
              {reports.map((r) => (
                <ReportCard key={r.id} report={r} onOpen={openReport} />
              ))}
            </div>
          </>
        )}
      </main>

      <FeatureIntroSheet
        open={reportsTip.tipOpen}
        featureKey="reports"
        onClose={reportsTip.closeTip}
        onConfirm={reportsTip.confirmTip}
      />
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="text-center">
      <div className="text-stencil text-[9px] text-muted-foreground tracking-[0.15em]">
        {label}
      </div>
      <div className="text-display text-base mt-0.5 tabular-nums">{value}</div>
    </div>
  );
}

function ReportCard({
  report,
  onOpen,
}: {
  report: WorkoutReport;
  onOpen: (id: string) => void;
}) {
  const sets = report.exercises.reduce((s, e) => s + e.setsCompleted, 0);
  const isAuto = report.mode === "auto";
  const summary = reportSummary(report);
  const issueCount = report.issues.length;

  return (
    <button
      type="button"
      onClick={() => onOpen(report.id)}
      className="block w-full text-left rounded-2xl p-4 active:scale-[0.995] transition group"
      style={{
        background: "oklch(0.135 0.006 270)",
        border: "1px solid oklch(0.24 0.01 270)",
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {/* Top row: mode + date */}
          <div className="flex items-center gap-2">
            <span
              className="text-stencil text-[9px] tracking-[0.18em] px-2 py-[3px] rounded"
              style={
                isAuto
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
              {isAuto ? "AUTO" : "MANUAL"}
            </span>
            <span className="text-mono text-[10px] text-muted-foreground">
              {formatRelativeDate(report.startedAt)}
            </span>
          </div>

          {/* Title */}
          <div className="text-display text-[15px] mt-2 leading-tight truncate">
            {report.title}
          </div>

          {/* Coach summary */}
          <div className="text-mono text-[11px] text-muted-foreground mt-1 leading-snug line-clamp-2">
            {summary}
          </div>

          {/* Bottom meta row */}
          <div className="flex items-center gap-3 mt-2.5 text-mono text-[10px] text-muted-foreground">
            <MetaItem icon={Clock} value={formatDuration(report.durationSec)} />
            <MetaItem icon={Dumbbell} value={`${sets} set${sets === 1 ? "" : "s"}`} />
            {issueCount > 0 && (
              <span
                className="flex items-center gap-1"
                style={{ color: "var(--color-ember)" }}
              >
                <AlertTriangle size={10} />
                {issueCount} fix{issueCount === 1 ? "" : "es"}
              </span>
            )}
          </div>
        </div>

        <ChevronRight
          size={16}
          className="text-muted-foreground shrink-0 mt-1 group-active:translate-x-0.5 transition"
        />
      </div>
    </button>
  );
}

function MetaItem({
  icon: Icon,
  value,
}: {
  icon: React.ComponentType<{ size?: number }>;
  value: string;
}) {
  return (
    <span className="flex items-center gap-1 tabular-nums">
      <Icon size={10} />
      {value}
    </span>
  );
}
