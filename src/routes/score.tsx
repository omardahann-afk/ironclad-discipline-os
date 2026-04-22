import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useApp, computeScore } from "../lib/store";
import { ScoreRing } from "../components/ScoreRing";
import { AuthGate } from "../components/AuthGate";

export const Route = createFileRoute("/score")({
  head: () => ({
    meta: [{ title: "Score — IRONCLAD" }, { name: "description", content: "Daily score breakdown and history." }],
  }),
  component: () => (
    <AuthGate>
      <Score />
    </AuthGate>
  ),
});

function Score() {
  const { state } = useApp();
  if (!state.onboarded) return <Navigate to="/" />;
  const score = computeScore(state.goals);

  const history = [...state.scoreHistory.slice(0, -1), { day: "Today", score }];
  const max = 100;

  return (
    <div className="px-5 pt-8">
      <div className="text-stencil text-[10px] text-muted-foreground">Performance</div>
      <h1 className="text-display text-3xl mt-0.5">Score</h1>

      <div className="mt-6 card-iron p-6 flex flex-col items-center">
        <ScoreRing score={score} threshold={state.threshold} />
      </div>

      {/* breakdown */}
      <div className="mt-6 text-stencil text-xs">Breakdown</div>
      <div className="mt-3 card-iron p-4 space-y-3">
        {state.goals.map((g) => {
          const earned = g.completed ? g.weight : 0;
          const pct = (earned / Math.max(g.weight, 1)) * 100;
          return (
            <div key={g.id}>
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-display">{g.title}</span>
                  {g.critical && (
                    <span
                      className="text-stencil text-[9px] px-1.5 py-0.5 rounded"
                      style={{ background: "oklch(0.62 0.22 25 / 0.18)", color: "oklch(0.78 0.2 30)" }}
                    >
                      Crit
                    </span>
                  )}
                </div>
                <div className="text-mono text-xs tabular-nums">
                  <span style={{ color: earned > 0 ? "var(--color-foreground)" : "var(--color-muted-foreground)" }}>
                    {earned}
                  </span>
                  <span className="text-muted-foreground"> / {g.weight}</span>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full overflow-hidden" style={{ background: "oklch(0.22 0.008 270)" }}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${pct}%`,
                    background: earned > 0
                      ? "linear-gradient(90deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))"
                      : "transparent",
                  }}
                />
              </div>
            </div>
          );
        })}
        <div className="hairline mt-2" />
        <div className="flex items-center justify-between">
          <div className="text-stencil text-xs">Total</div>
          <div className="text-display text-2xl tabular-nums">
            {score}<span className="text-sm text-muted-foreground"> / 100</span>
          </div>
        </div>
      </div>

      {/* 7-day chart */}
      <div className="mt-6 text-stencil text-xs">Last 7 Days</div>
      <div className="mt-3 card-iron p-5">
        <div className="flex items-end justify-between h-40 gap-2">
          {history.map((h, i) => {
            const isToday = i === history.length - 1;
            const pass = h.score >= state.threshold;
            const heightPct = (h.score / max) * 100;
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-2">
                <div className="text-mono text-[10px] tabular-nums text-muted-foreground">
                  {h.score}
                </div>
                <div
                  className="w-full rounded-md relative overflow-hidden"
                  style={{
                    height: "100%",
                    background: "oklch(0.22 0.008 270)",
                    minHeight: 4,
                  }}
                >
                  <div
                    className="absolute bottom-0 inset-x-0 rounded-md transition-all duration-700"
                    style={{
                      height: `${heightPct}%`,
                      background: isToday
                        ? "linear-gradient(180deg, oklch(0.85 0.18 60), oklch(0.65 0.22 40))"
                        : pass
                          ? "linear-gradient(180deg, oklch(0.55 0.012 270), oklch(0.40 0.012 270))"
                          : "linear-gradient(180deg, oklch(0.45 0.15 25), oklch(0.35 0.15 25))",
                    }}
                  />
                  {/* threshold line */}
                  <div
                    className="absolute inset-x-0 border-t border-dashed"
                    style={{
                      bottom: `${state.threshold}%`,
                      borderColor: "oklch(0.72 0.20 55 / 0.5)",
                    }}
                  />
                </div>
                <div className="text-stencil text-[9px] text-muted-foreground">{h.day}</div>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex items-center gap-2 text-mono text-[10px] text-muted-foreground">
          <span className="inline-block w-3 border-t border-dashed" style={{ borderColor: "oklch(0.72 0.20 55 / 0.7)" }} />
          Threshold: {state.threshold}
        </div>
      </div>
    </div>
  );
}
