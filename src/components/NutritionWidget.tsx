import { Link } from "@tanstack/react-router";
import { Camera, Drumstick, Flame } from "lucide-react";
import { useApp, todayStr } from "../lib/store";
import { totalsFor } from "../lib/nutrition";

export function NutritionWidget() {
  const { state } = useApp();
  const today = todayStr();
  const meals = (state.meals ?? []).filter((m) => m.date === today);
  const totals = totalsFor(meals);

  return (
    <div
      className="rounded-2xl p-4"
      style={{
        background: "linear-gradient(180deg, oklch(0.20 0.008 270) 0%, oklch(0.16 0.006 270) 100%)",
        border: "1px solid var(--color-border)",
      }}
    >
      <div className="flex items-center justify-between">
        <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          Fuel Today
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
            <Flame size={14} style={{ color: "var(--color-ember)" }} />
            <div className="text-display text-2xl tabular-nums leading-none">
              {totals.calories}
              <span className="text-xs text-muted-foreground"> kcal</span>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-1 text-mono text-[11px] text-muted-foreground">
            <Drumstick size={11} style={{ color: "oklch(0.74 0.16 150)" }} />
            {totals.protein_g}g protein · {meals.length} meal{meals.length === 1 ? "" : "s"}
          </div>
        </div>
        <Link
          to="/nutrition"
          className="rounded-xl px-3 py-2 flex items-center gap-1.5 active:scale-95 transition"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
        >
          <Camera size={14} strokeWidth={2.5} />
          <span className="text-stencil text-[10px]">Scan Food</span>
        </Link>
      </div>
    </div>
  );
}
