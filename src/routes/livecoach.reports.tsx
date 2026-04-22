import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Clock, Dumbbell, FileText, X } from "lucide-react";
import {
  formatDuration,
  formatReportDate,
  listReports,
  type WorkoutReport,
} from "../lib/workoutReport";

export const Route = createFileRoute("/livecoach/reports")({
  head: () => ({
    meta: [
      { title: "Past Sessions — IRONCLAD" },
      { name: "description", content: "Review past Live Coach sessions." },
    ],
  }),
  component: ReportsPage,
});

function ReportsPage() {
  const navigate = useNavigate();
  const [reports, setReports] = useState<WorkoutReport[] | null>(null);

  useEffect(() => {
    setReports(listReports());
  }, []);

  return (
    <div className="min-h-dvh" style={{ background: "oklch(0.10 0.005 270)" }}>
      <header
        className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center justify-between"
        style={{ borderBottom: "1px solid oklch(0.22 0.01 270)" }}
      >
        <button
          onClick={() => navigate({ to: "/home" })}
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
        >
          <ArrowLeft size={16} />
        </button>
        <div>
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            LIVE COACH
          </div>
          <div className="text-display text-sm leading-tight text-center">Past Sessions</div>
        </div>
        <Link
          to="/livecoach"
          className="w-9 h-9 rounded-full flex items-center justify-center"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.30 0.01 270)" }}
        >
          <X size={16} />
        </Link>
      </header>

      <main className="px-4 py-5 max-w-xl mx-auto">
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
            <div className="text-mono text-[11px] text-muted-foreground max-w-[240px]">
              Run a Live Coach session — IRONCLAD will generate a report when you're done.
            </div>
            <Link
              to="/livecoach"
              className="mt-3 px-5 py-2.5 rounded-lg text-mono text-[11px]"
              style={{
                background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
              }}
            >
              START LIVE COACH
            </Link>
          </div>
        )}

        {reports && reports.length > 0 && (
          <div className="space-y-2">
            {reports.map((r) => (
              <Link
                key={r.id}
                to="/livecoach/report/$id"
                params={{ id: r.id }}
                className="block rounded-xl p-4 active:scale-[0.99] transition"
                style={{
                  background: "oklch(0.14 0.006 270)",
                  border: "1px solid oklch(0.26 0.01 270)",
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-stencil text-[9px] px-1.5 py-0.5 rounded"
                        style={{
                          background: r.mode === "auto"
                            ? "oklch(0.62 0.22 40 / 0.18)"
                            : "oklch(0.20 0.01 270)",
                          color: r.mode === "auto" ? "var(--color-ember)" : "var(--color-iron)",
                        }}
                      >
                        {r.mode === "auto" ? "AUTO" : "MANUAL"}
                      </span>
                      <span className="text-mono text-[10px] text-muted-foreground">
                        {formatReportDate(r.startedAt)}
                      </span>
                    </div>
                    <div className="text-display text-sm mt-1.5 truncate">{r.title}</div>
                    <div className="flex items-center gap-3 mt-1.5 text-mono text-[10px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock size={10} />
                        {formatDuration(r.durationSec)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Dumbbell size={10} />
                        {r.exercises.reduce((s, e) => s + e.setsCompleted, 0)} sets
                      </span>
                      {r.issues.length > 0 && (
                        <span style={{ color: "var(--color-ember)" }}>
                          {r.issues.length} note{r.issues.length === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
