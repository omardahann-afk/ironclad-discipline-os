// Track hub — chooser between Food Diary and Strength (Weights).
// Designed to match the existing IRONCLAD card aesthetic. No data fetching;
// it's a thin router layer so the Track tab in BottomNav has a real page.

import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, Dumbbell, UtensilsCrossed, Calendar } from "lucide-react";

export const Route = createFileRoute("/track")({
  head: () => ({
    meta: [
      { title: "Track — IRONCLAD" },
      { name: "description", content: "Log food and strength. Fast and minimal." },
    ],
  }),
  component: TrackHub,
});

function TrackHub() {
  return (
    <div className="px-5 pt-8 pb-24">
      <div className="flex items-center justify-between">
        <Link
          to="/home"
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          <ArrowLeft size={16} />
        </Link>
        <div className="text-stencil text-[10px] tracking-[0.25em] text-muted-foreground">
          DAILY LOG
        </div>
      </div>

      <div className="mt-6">
        <div
          className="text-stencil text-[10px] tracking-[0.25em]"
          style={{ color: "var(--color-ember)" }}
        >
          TRACK
        </div>
        <h1 className="text-display text-3xl mt-1.5 leading-tight">What to Log</h1>
        <p className="text-mono text-[12px] text-muted-foreground mt-2">
          Pick a category. Keep it fast — input takes seconds.
        </p>
      </div>

      <div className="mt-6 space-y-3">
        <ChooserCard
          to="/food"
          icon={UtensilsCrossed}
          eyebrow="FUEL"
          title="Food Diary"
          description="Log meals or use it as a daily food journal."
          tutorial="track-food"
        />
        <ChooserCard
          to="/weights"
          icon={Dumbbell}
          eyebrow="STRENGTH"
          title="Weights"
          description="Track sets per exercise to see progression."
          tutorial="track-weights"
        />
        <ChooserCard
          to="/schedule"
          icon={Calendar}
          eyebrow="PLAN"
          title="Training Schedule"
          description="Plan your next 14 days of training."
          tutorial="track-schedule"
        />
      </div>
    </div>
  );
}

function ChooserCard({
  to,
  icon: Icon,
  eyebrow,
  title,
  description,
  tutorial,
}: {
  to: "/food" | "/weights" | "/schedule";
  icon: React.ComponentType<{ size?: number }>;
  eyebrow: string;
  title: string;
  description: string;
  tutorial: string;
}) {
  return (
    <Link
      to={to}
      data-tutorial={tutorial}
      className="block w-full rounded-2xl p-5 active:scale-[0.99] transition"
      style={{
        background: "linear-gradient(135deg, oklch(0.18 0.012 270) 0%, oklch(0.12 0.006 270) 100%)",
        border: "1px solid oklch(0.30 0.01 270)",
      }}
    >
      <div className="flex items-start gap-4">
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
          style={{
            background: "oklch(0.18 0.04 50)",
            border: "1px solid var(--color-ember)",
            color: "var(--color-ember)",
          }}
        >
          <Icon size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <div
            className="text-stencil text-[9px] tracking-[0.25em]"
            style={{ color: "var(--color-ember)" }}
          >
            {eyebrow}
          </div>
          <div className="text-display text-lg mt-1 leading-tight">{title}</div>
          <div className="text-mono text-[12px] text-muted-foreground mt-1.5 leading-relaxed">
            {description}
          </div>
        </div>
        <ChevronRight size={18} className="text-muted-foreground shrink-0 mt-1" />
      </div>
    </Link>
  );
}
