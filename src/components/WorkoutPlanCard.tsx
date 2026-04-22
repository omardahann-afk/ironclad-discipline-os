import { useState } from "react";
import { Download, ChevronDown, Image as ImageIcon, Loader2, Mic } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import type { WorkoutPlan, Exercise } from "../lib/workoutPlan";
import { downloadPlanAsXlsx } from "../lib/workoutPlan";

export function WorkoutPlanCard({ plan }: { plan: WorkoutPlan }) {
  const [activeDay, setActiveDay] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const navigate = useNavigate();

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadPlanAsXlsx(plan);
    } catch (e) {
      console.error("xlsx download failed", e);
    } finally {
      setDownloading(false);
    }
  };

  const handleStartLiveCoach = () => {
    if (typeof window === "undefined") return;
    sessionStorage.setItem(
      "ironclad:livecoach:session",
      JSON.stringify({ plan, dayIndex: activeDay }),
    );
    navigate({ to: "/livecoach" });
  };

  const day = plan.days[activeDay] ?? plan.days[0];

  return (
    <div
      className="rounded-2xl overflow-hidden border"
      style={{
        background: "linear-gradient(180deg, oklch(0.20 0.012 60), oklch(0.16 0.008 270))",
        borderColor: "oklch(0.55 0.18 40 / 0.35)",
        borderTopLeftRadius: 6,
      }}
    >
      {/* header */}
      <div className="px-4 pt-3 pb-3" style={{ borderBottom: "1px solid oklch(0.30 0.02 60 / 0.5)" }}>
        <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          IRONCLAD PROGRAM
        </div>
        <div className="text-display text-base leading-tight mt-0.5">{plan.title}</div>
        <div className="text-mono text-[10px] text-muted-foreground mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
          <span>{plan.weeks}wk</span>
          <span>·</span>
          <span>{plan.sessionMinutes}min</span>
          <span>·</span>
          <span className="capitalize">{plan.location || "any"}</span>
          <span>·</span>
          <span className="capitalize">{plan.experience || "any"}</span>
          <span>·</span>
          <span className="capitalize" style={{ color: "var(--color-ember)" }}>
            {plan.goal}
          </span>
        </div>
      </div>

      {/* day tabs */}
      <div
        className="flex gap-1 overflow-x-auto px-2 py-2 scrollbar-none"
        style={{ borderBottom: "1px solid oklch(0.25 0.01 270 / 0.6)" }}
      >
        {plan.days.map((d, i) => (
          <button
            key={i}
            onClick={() => setActiveDay(i)}
            className="text-mono text-[11px] px-2.5 py-1.5 rounded-md whitespace-nowrap transition active:scale-95"
            style={{
              background: i === activeDay ? "oklch(0.62 0.22 40 / 0.22)" : "oklch(0.18 0.008 270)",
              border: `1px solid ${i === activeDay ? "oklch(0.62 0.22 40 / 0.5)" : "oklch(0.28 0.01 270)"}`,
              color: i === activeDay ? "oklch(0.92 0.05 60)" : "oklch(0.7 0.02 80)",
            }}
          >
            {d.day}
          </button>
        ))}
      </div>

      {/* day body */}
      <div className="px-3 py-3 space-y-2">
        {day.focus && (
          <div className="text-mono text-[10px] text-muted-foreground px-1">{day.focus}</div>
        )}
        {day.exercises.map((ex, i) => (
          <ExerciseRow key={i} exercise={ex} />
        ))}
      </div>

      {/* next action + download */}
      <div
        className="px-4 py-3 space-y-3"
        style={{ borderTop: "1px solid oklch(0.25 0.01 270 / 0.6)", background: "oklch(0.13 0.005 270 / 0.5)" }}
      >
        <div className="text-stencil text-[9px]" style={{ color: "var(--color-ember)" }}>
          Next action
        </div>
        <div className="text-display text-sm leading-snug -mt-2">{plan.nextAction}</div>
        {plan.progression && (
          <div className="text-mono text-[10px] text-muted-foreground leading-relaxed">
            Progression: {plan.progression}
          </div>
        )}
        <button
          onClick={handleStartLiveCoach}
          data-tutorial="chat-begin-live"
          className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-mono text-[11px] transition active:scale-[0.98]"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
            boxShadow: "0 8px 24px -8px oklch(0.62 0.22 40 / 0.5)",
          }}
        >
          <Mic size={14} strokeWidth={2.5} />
          START LIVE COACH · {plan.days[activeDay]?.day ?? "DAY 1"}
        </button>
        <button
          onClick={handleDownload}
          disabled={downloading}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-mono text-[11px] transition active:scale-[0.98] disabled:opacity-60"
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
            color: "var(--color-foreground)",
          }}
        >
          {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} strokeWidth={2.5} />}
          {downloading ? "BUILDING FILE…" : "DOWNLOAD .XLSX"}
        </button>
      </div>
    </div>
  );
}

function ExerciseRow({ exercise }: { exercise: Exercise }) {
  const [open, setOpen] = useState(false);
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);

  const loadImage = async () => {
    if (imgUrl || imgLoading) return;
    setImgLoading(true);
    setImgError(null);
    try {
      const res = await fetch("/api/exercise-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exercise: exercise.name }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 429) setImgError("Rate limited. Try again.");
      else if (res.status === 402) setImgError("AI credits exhausted.");
      else if (!res.ok || !data?.image) setImgError("Image unavailable.");
      else setImgUrl(data.image);
    } catch {
      setImgError("Network error.");
    } finally {
      setImgLoading(false);
    }
  };

  return (
    <div
      className="rounded-lg overflow-hidden"
      style={{ background: "oklch(0.16 0.008 270)", border: "1px solid oklch(0.26 0.01 270)" }}
    >
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2 flex items-center gap-2 text-left"
      >
        <div className="flex-1 min-w-0">
          <div className="text-display text-sm leading-tight truncate">{exercise.name}</div>
          <div className="text-mono text-[10px] text-muted-foreground mt-0.5">
            {exercise.sets}×{exercise.reps} · rest {exercise.rest}
            {exercise.weight ? ` · ${exercise.weight}` : ""}
          </div>
        </div>
        <ChevronDown
          size={14}
          className="shrink-0 transition"
          style={{ transform: open ? "rotate(180deg)" : "none", color: "var(--color-iron)" }}
        />
      </button>
      {open && (
        <div
          className="px-3 pb-3 pt-1 space-y-2"
          style={{ borderTop: "1px solid oklch(0.22 0.01 270)" }}
        >
          {exercise.notes && (
            <div className="text-[12px] leading-relaxed text-muted-foreground">{exercise.notes}</div>
          )}
          {!imgUrl && !imgLoading && !imgError && (
            <button
              onClick={loadImage}
              className="flex items-center gap-1.5 text-mono text-[10px] px-2 py-1 rounded transition active:scale-95"
              style={{
                background: "oklch(0.22 0.01 270)",
                border: "1px solid oklch(0.32 0.01 270)",
                color: "var(--color-ember)",
              }}
            >
              <ImageIcon size={11} /> SHOW FORM
            </button>
          )}
          {imgLoading && (
            <div className="flex items-center gap-1.5 text-mono text-[10px] text-muted-foreground">
              <Loader2 size={11} className="animate-spin" /> Generating demo…
            </div>
          )}
          {imgError && (
            <div className="text-mono text-[10px]" style={{ color: "oklch(0.75 0.15 30)" }}>
              {imgError}
            </div>
          )}
          {imgUrl && (
            <img
              src={imgUrl}
              alt={`${exercise.name} demonstration`}
              className="w-full rounded-md"
              style={{ border: "1px solid oklch(0.30 0.02 60 / 0.4)" }}
            />
          )}
        </div>
      )}
    </div>
  );
}
