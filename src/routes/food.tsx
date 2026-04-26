import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Plus, Sparkles, Trash2, UtensilsCrossed, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  addFoodEntry,
  deleteFoodEntry,
  listFoodEntries,
  type FoodEntry,
} from "../lib/foodDiary";
import { supabase } from "../integrations/supabase/client";
import { useMiniTour } from "../hooks/useTutorial";
import { MiniTour } from "../components/tutorial/MiniTour";
import { FoodPhotoCapture } from "../components/FoodPhotoCapture";

type Confidence = "high" | "medium" | "low";
type AiEstimate = {
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  items: { name: string; portion: string; calories: number }[];
  confidence: Confidence;
  clarifying_question: string;
  notes: string;
};

const CONF_STYLES: Record<Confidence, { label: string; bg: string; fg: string }> = {
  high: { label: "HIGH", bg: "oklch(0.30 0.10 145 / 0.35)", fg: "oklch(0.85 0.15 145)" },
  medium: { label: "MEDIUM", bg: "oklch(0.30 0.10 80 / 0.35)", fg: "oklch(0.85 0.15 80)" },
  low: { label: "LOW", bg: "oklch(0.30 0.10 30 / 0.35)", fg: "oklch(0.82 0.18 35)" },
};

export const Route = createFileRoute("/food")({
  head: () => ({
    meta: [
      { title: "Food Diary — IRONCLAD" },
      { name: "description", content: "Log meals and notes." },
    ],
  }),
  component: FoodDiary,
});

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function FoodDiary() {
  const nav = useNavigate();
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [calories, setCalories] = useState("");
  const [notes, setNotes] = useState("");
  const [mealTime, setMealTime] = useState("meal");
  const [busy, setBusy] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiEstimate, setAiEstimate] = useState<AiEstimate | null>(null);
  const [aiAnswer, setAiAnswer] = useState("");
  const [aiEdited, setAiEdited] = useState(false);
  const tour = useMiniTour("food", { enabled: !loading });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        nav({ to: "/auth" });
        return;
      }
      try {
        const list = await listFoodEntries(todayISO());
        if (!cancelled) setEntries(list);
      } catch (e) {
        toast.error("Failed to load entries");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nav]);

  const analyzeText = async (context?: string) => {
    if (!name.trim()) {
      toast.error("Describe the meal first");
      return;
    }
    setAnalyzing(true);
    setAiEstimate(null);
    try {
      const res = await fetch("/api/analyze-food", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: name.trim(), context }),
      });
      if (res.status === 429) {
        toast.error("Coach offline. Continue training.");
        return;
      }
      if (res.status === 402) {
        toast.error("Coach offline. Continue training.");
        return;
      }
      const json = (await res.json().catch(() => null)) as {
        result?: AiEstimate;
      } | null;
      if (!json?.result) {
        toast.error("AI couldn't estimate this. Try more detail.");
        return;
      }
      setAiEstimate(json.result);
      setName(json.result.name);
      setCalories(String(json.result.calories || ""));
      if (json.result.notes && !notes.trim()) setNotes(json.result.notes);
      setAiEdited(false);
    } catch {
      toast.error("Network error.");
    } finally {
      setAnalyzing(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Add a name");
      return;
    }
    setBusy(true);
    try {
      // Compose final notes with macros + confidence when AI was used
      const macroLine = aiEstimate
        ? `P${aiEstimate.protein_g}g · C${aiEstimate.carbs_g}g · F${aiEstimate.fats_g}g`
        : "";
      const conf = aiEstimate ? `[${aiEstimate.confidence}]` : "";
      const editMark = aiEstimate && aiEdited ? " (edited)" : "";
      const userNote = notes.trim();
      const finalNotes = aiEstimate
        ? [conf, macroLine, userNote && `— ${userNote}${editMark}`].filter(Boolean).join(" ")
        : userNote;

      const created = await addFoodEntry({
        name: name.trim(),
        calories: calories ? Math.max(0, Math.min(10000, Number(calories))) : null,
        notes: finalNotes,
        meal_time: mealTime,
        eaten_on: todayISO(),
      });
      setEntries((p) => [created, ...p]);
      setName("");
      setCalories("");
      setNotes("");
      setAiEstimate(null);
      setAiAnswer("");
      setAiEdited(false);
      toast.success("Logged");
    } catch (e) {
      toast.error("Could not save entry");
    } finally {
      setBusy(false);
    }
  };

  const removeEntry = async (id: string) => {
    const prev = entries;
    setEntries((p) => p.filter((e) => e.id !== id));
    try {
      await deleteFoodEntry(id);
    } catch {
      setEntries(prev);
      toast.error("Could not delete");
    }
  };

  const totalCalories = entries.reduce((sum, e) => sum + (e.calories ?? 0), 0);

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
          {todayISO()}
        </div>
      </div>

      <div className="mt-6">
        <div className="text-stencil text-[10px] tracking-[0.25em]" style={{ color: "var(--color-ember)" }}>
          FUEL
        </div>
        <h1 className="text-display text-3xl mt-1.5 leading-tight">Today</h1>
      </div>

      {/* Today total */}
      <div
        className="mt-5 rounded-2xl p-4 flex items-center justify-between"
        style={{
          background: "oklch(0.18 0.04 50 / 0.4)",
          border: "1px solid oklch(0.32 0.04 50)",
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: "oklch(0.16 0.01 270)", color: "var(--color-ember)" }}
          >
            <UtensilsCrossed size={18} />
          </div>
          <div>
            <div className="text-stencil text-[10px] text-muted-foreground tracking-[0.2em]">
              ENTRIES
            </div>
            <div className="text-display text-xl">{entries.length}</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-stencil text-[10px] text-muted-foreground tracking-[0.2em]">
            CALORIES
          </div>
          <div className="text-display text-xl">{totalCalories || "—"}</div>
        </div>
      </div>

      {/* Photo capture + AI estimate (enhancement, not replacement) */}
      <div className="mt-5">
        <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-2">
          QUICK CAPTURE
        </div>
        <FoodPhotoCapture
          todayISO={todayISO()}
          onSaved={(entry) => setEntries((p) => [entry, ...p])}
        />
      </div>

      {/* Manual entry form */}
      <form onSubmit={submit} className="mt-5 space-y-3" data-tutorial="food-input">
        <div className="relative">
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (aiEstimate) setAiEdited(true);
            }}
            maxLength={200}
            placeholder="What did you eat?"
            className="w-full card-iron px-4 py-3 pr-12 outline-none focus:ember-glow text-base"
          />
          <button
            type="button"
            onClick={() => analyzeText()}
            disabled={analyzing || !name.trim()}
            aria-label="Estimate with AI"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center active:scale-90 transition-transform duration-75 disabled:opacity-40"
            style={{ background: "var(--color-ember)", color: "oklch(0.13 0.005 270)" }}
          >
            {analyzing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} strokeWidth={2.75} />}
          </button>
        </div>

        {/* AI estimate panel */}
        {aiEstimate && (
          <div
            className="rounded-xl p-3 space-y-2"
            style={{
              background: "oklch(0.16 0.008 270)",
              border: "1px solid oklch(0.25 0.01 270)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={12} style={{ color: "var(--color-ember)" }} />
                <span
                  className="text-stencil text-[10px] tracking-[0.2em]"
                  style={{ color: "var(--color-ember)" }}
                >
                  AI ESTIMATE
                </span>
              </div>
              <span
                className="text-stencil text-[9px] tracking-[0.2em] px-2 py-0.5 rounded-full"
                style={{
                  background: CONF_STYLES[aiEstimate.confidence].bg,
                  color: CONF_STYLES[aiEstimate.confidence].fg,
                }}
              >
                {CONF_STYLES[aiEstimate.confidence].label}
              </span>
            </div>

            {aiEstimate.confidence === "low" && aiEstimate.clarifying_question && (
              <div
                className="rounded-lg p-2 space-y-2"
                style={{
                  background: "oklch(0.20 0.05 35 / 0.4)",
                  border: "1px solid oklch(0.32 0.06 35)",
                }}
              >
                <div className="text-mono text-[12px]">{aiEstimate.clarifying_question}</div>
                <div className="flex gap-2">
                  <input
                    value={aiAnswer}
                    onChange={(e) => setAiAnswer(e.target.value)}
                    placeholder="Your answer…"
                    maxLength={200}
                    className="flex-1 card-iron px-3 py-2 outline-none focus:ember-glow text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => aiAnswer.trim() && analyzeText(aiAnswer.trim())}
                    disabled={!aiAnswer.trim() || analyzing}
                    className="rounded-lg px-3 py-2 text-stencil text-[10px] tracking-[0.2em] active:scale-[0.97] transition-transform duration-75 disabled:opacity-40"
                    style={{ background: "var(--color-ember)", color: "oklch(0.13 0.005 270)" }}
                  >
                    REFINE
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1">
              {aiEstimate.items.slice(0, 8).map((it, i) => (
                <div
                  key={i}
                  className="text-mono text-[11px] flex items-center justify-between gap-2"
                >
                  <span className="truncate">
                    {it.name}{" "}
                    <span className="text-muted-foreground">· {it.portion}</span>
                  </span>
                  <span className="text-muted-foreground shrink-0">{it.calories} kcal</span>
                </div>
              ))}
            </div>
            <div className="text-mono text-[11px] text-muted-foreground pt-1 border-t border-border">
              P {aiEstimate.protein_g}g · C {aiEstimate.carbs_g}g · F {aiEstimate.fats_g}g
            </div>
            {aiEstimate.confidence === "low" && (
              <div className="text-mono text-[10px] text-muted-foreground">
                Confirm portions for better accuracy.
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <input
            inputMode="numeric"
            pattern="[0-9]*"
            value={calories}
            onChange={(e) => {
              setCalories(e.target.value.replace(/[^0-9]/g, ""));
              if (aiEstimate) setAiEdited(true);
            }}
            placeholder="kcal (opt)"
            className="card-iron px-4 py-3 outline-none focus:ember-glow text-base"
          />
          <select
            value={mealTime}
            onChange={(e) => setMealTime(e.target.value)}
            className="card-iron px-4 py-3 outline-none focus:ember-glow text-base"
          >
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
            <option value="meal">Meal</option>
          </select>
        </div>
        <textarea
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            if (aiEstimate) setAiEdited(true);
          }}
          maxLength={1000}
          rows={2}
          placeholder="Notes (optional)"
          className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base resize-none"
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full flex items-center justify-between rounded-xl px-5 py-3.5 active:scale-[0.97] transition-transform duration-75 disabled:opacity-50"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
        >
          <span className="text-stencil text-xs tracking-[0.2em]">
            {busy ? "SAVING…" : "ADD"}
          </span>
          <Plus size={16} strokeWidth={2.75} />
        </button>
      </form>

      {/* List */}
      <div className="mt-6 space-y-2" data-tutorial="food-list">
        <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
          TODAY
        </div>
        {loading ? (
          <div className="text-mono text-xs text-muted-foreground">Loading…</div>
        ) : entries.length === 0 ? (
          <div className="card-iron p-4 text-mono text-xs text-muted-foreground">
            No entries yet. Log your first above.
          </div>
        ) : (
          entries.map((e) => (
            <div
              key={e.id}
              className="card-iron p-4 flex items-start justify-between gap-3"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-display text-base truncate">{e.name}</span>
                  {e.calories !== null && (
                    <span className="text-stencil text-[10px] text-muted-foreground">
                      · {e.calories} kcal
                    </span>
                  )}
                </div>
                <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mt-1">
                  {e.meal_time.toUpperCase()}
                </div>
                {e.notes && (
                  <div className="text-mono text-[12px] text-muted-foreground mt-1.5">
                    {e.notes}
                  </div>
                )}
              </div>
              <button
                onClick={() => removeEntry(e.id)}
                aria-label="Delete"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-muted-foreground active:scale-90 transition-transform duration-75"
                style={{ background: "oklch(0.18 0.008 270)" }}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>

      {tour.show && <MiniTour tourKey="food" onFinish={tour.dismiss} />}
    </div>
  );
}
