import { Link } from "@tanstack/react-router";
import { Camera, Drumstick, Flame, AlertTriangle } from "lucide-react";
import { useApp, todayStr } from "../lib/store";
import { totalsFor } from "../lib/nutrition";
import { fuelStatus } from "../lib/ironcladVoice";

export function NutritionWidget() {
  const { state } = useApp();
  const today = todayStr();
  const meals = (state.meals ?? []).filter((m) => m.date === today);
  const totals = totalsFor(meals);
  const fuel = fuelStatus({
    meals: meals.length,
    calories: totals.calories,
    protein_g: totals.protein_g,
  });

  // Critical = empty fuel. Highlight the card and surface a CRITICAL badge.
  const isCritical = fuel.level === "critical";
  const isLow = fuel.level === "low_protein";

  return (
    <div
      className="rounded-2xl p-4 relative overflow-hidden"
      style={{
        background: isCritical
          ? "linear-gradient(135deg, oklch(0.28 0.16 25 / 0.55) 0%, oklch(0.16 0.01 270) 100%)"
          : isLow
            ? "linear-gradient(135deg, oklch(0.26 0.10 50 / 0.45) 0%, oklch(0.16 0.006 270) 100%)"
            : "linear-gradient(180deg, oklch(0.20 0.008 270) 0%, oklch(0.16 0.006 270) 100%)",
        border: `1px solid ${
          isCritical
            ? "oklch(0.58 0.24 25 / 0.55)"
            : isLow
              ? "oklch(0.55 0.18 55 / 0.45)"
              : "var(--color-border)"
        }`,
        boxShadow: isCritical ? "0 0 22px -10px oklch(0.58 0.24 25 / 0.55)" : undefined,
      }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
            Fuel Today
          </div>
          {isCritical && (
            <span
              className="text-stencil text-[9px] px-1.5 py-0.5 rounded inline-flex items-center gap-1 pulse"
              style={{
                background: "oklch(0.58 0.24 25 / 0.22)",
                color: "oklch(0.85 0.18 30)",
              }}
            >
              <AlertTriangle size={9} strokeWidth={2.5} /> CRITICAL
            </span>
          )}
          {isLow && (
            <span
              className="text-stencil text-[9px] px-1.5 py-0.5 rounded"
              style={{
                background: "oklch(0.55 0.18 55 / 0.22)",
                color: "oklch(0.86 0.16 60)",
              }}
            >
              LOW PROTEIN
            </span>
          )}
        </div>
        <Link
          to="/nutrition"
          className="text-stencil text-[10px] text-muted-foreground hover:text-foreground"
        >
          View →
        </Link>
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-1">
            {isCritical ? (
              <AlertTriangle
                size={14}
                style={{ color: "oklch(0.85 0.18 30)" }}
                strokeWidth={2.5}
              />
            ) : (
              <Flame size={14} style={{ color: "var(--color-ember)" }} />
            )}
            <div
              className="text-display text-2xl tabular-nums leading-none"
              style={isCritical ? { color: "oklch(0.92 0.10 30)" } : undefined}
            >
              {isCritical ? (
                fuel.headline
              ) : (
                <>
                  {totals.calories}
                  <span className="text-xs text-muted-foreground"> kcal</span>
                </>
              )}
            </div>
          </div>
          <div
            className="mt-1 flex items-center gap-1 text-mono text-[11px]"
            style={{
              color: isCritical
                ? "oklch(0.85 0.16 30)"
                : isLow
                  ? "oklch(0.86 0.14 55)"
                  : "var(--color-muted-foreground)",
            }}
          >
            {!isCritical && (
              <Drumstick size={11} style={{ color: "oklch(0.74 0.16 150)" }} />
            )}
            {fuel.detail}
          </div>
        </div>
        <Link
          to="/nutrition"
          className="rounded-xl px-3 py-2 flex items-center gap-1.5 active:scale-95 transition"
          style={{
            background: isCritical
              ? "linear-gradient(180deg, oklch(0.72 0.22 30), oklch(0.55 0.24 28))"
              : "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
        >
          <Camera size={14} strokeWidth={2.5} />
          <span className="text-stencil text-[10px]">
            {isCritical ? "Fuel Now" : "Scan Food"}
          </span>
        </Link>
      </div>

      {/* Consequence band — only when fuel is critical or low_protein. */}
      {(isCritical || isLow) && fuel.consequences.length > 0 && (
        <div
          className="mt-3 rounded-xl px-3 py-2.5"
          style={{
            background: isCritical
              ? "oklch(0.18 0.03 25 / 0.55)"
              : "oklch(0.18 0.02 50 / 0.55)",
            border: `1px dashed ${
              isCritical
                ? "oklch(0.58 0.24 25 / 0.55)"
                : "oklch(0.55 0.18 55 / 0.5)"
            }`,
          }}
        >
          <div
            className="text-stencil text-[9px] tracking-[0.18em]"
            style={{
              color: isCritical
                ? "oklch(0.86 0.16 30)"
                : "oklch(0.88 0.14 55)",
            }}
          >
            What's at risk
          </div>
          <ul className="mt-1.5 space-y-1">
            {fuel.consequences.map((c) => (
              <li
                key={c}
                className="flex items-start gap-1.5 text-[11px] leading-snug text-foreground/85"
              >
                <span
                  className="mt-[6px] inline-block w-1 h-1 rounded-full shrink-0"
                  style={{
                    background: isCritical
                      ? "oklch(0.78 0.20 30)"
                      : "oklch(0.78 0.18 55)",
                  }}
                />
                <span>{c}</span>
              </li>
            ))}
          </ul>
          {fuel.ifIgnored && (
            <div
              className="mt-2 text-mono text-[10px] tracking-wide"
              style={{
                color: isCritical
                  ? "oklch(0.92 0.08 30)"
                  : "oklch(0.90 0.10 55)",
              }}
            >
              {fuel.ifIgnored}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
