// Food Diary photo capture + AI estimate.
//
// Lightweight enhancement to the existing manual entry flow:
//   1. user picks/takes a photo (or chooses from library)
//   2. we send a base64 data URL to /api/analyze-food
//   3. AI returns a structured estimate (name, kcal, macros, items, confidence)
//   4. user reviews / edits / saves to Food Diary

import { useRef, useState } from "react";
import { Camera, ImagePlus, Loader2, Sparkles, X, Check } from "lucide-react";
import { toast } from "sonner";
import { addFoodEntry, type FoodEntry } from "../lib/foodDiary";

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

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

// Crude downscale to keep payload under server limits.
async function downscale(dataUrl: string, maxDim = 1024): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      if (!ctx) return resolve(dataUrl);
      ctx.drawImage(img, 0, 0, w, h);
      try {
        resolve(c.toDataURL("image/jpeg", 0.82));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

const CONFIDENCE_STYLES: Record<Confidence, { label: string; bg: string; fg: string }> = {
  high: {
    label: "HIGH",
    bg: "oklch(0.30 0.10 145 / 0.35)",
    fg: "oklch(0.85 0.15 145)",
  },
  medium: {
    label: "MEDIUM",
    bg: "oklch(0.30 0.10 80 / 0.35)",
    fg: "oklch(0.85 0.15 80)",
  },
  low: {
    label: "LOW",
    bg: "oklch(0.30 0.10 30 / 0.35)",
    fg: "oklch(0.82 0.18 35)",
  },
};

export function FoodPhotoCapture({
  onSaved,
  todayISO,
}: {
  onSaved: (entry: FoodEntry) => void;
  todayISO: string;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const camRef = useRef<HTMLInputElement | null>(null);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [estimate, setEstimate] = useState<AiEstimate | null>(null);
  const [fallback, setFallback] = useState(false);

  // Editable fields for the review card
  const [name, setName] = useState("");
  const [calories, setCalories] = useState("");
  const [notes, setNotes] = useState("");
  const [mealTime, setMealTime] = useState("meal");
  const [edited, setEdited] = useState(false);
  const [saving, setSaving] = useState(false);

  // Clarifying answer
  const [answer, setAnswer] = useState("");

  const reset = () => {
    setImageUrl(null);
    setEstimate(null);
    setFallback(false);
    setName("");
    setCalories("");
    setNotes("");
    setMealTime("meal");
    setAnswer("");
    setEdited(false);
    if (fileRef.current) fileRef.current.value = "";
    if (camRef.current) camRef.current.value = "";
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      toast.error("Image too large (max 12MB)");
      return;
    }
    try {
      const raw = await fileToDataUrl(file);
      const small = await downscale(raw);
      setImageUrl(small);
      await analyze(small);
    } catch {
      toast.error("Could not read image");
    }
  };

  const analyze = async (dataUrl: string, context?: string) => {
    setAnalyzing(true);
    setEstimate(null);
    try {
      const res = await fetch("/api/analyze-food", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl: dataUrl, context }),
      });
      if (res.status === 429) {
        toast.error("AI is busy. Try again in a moment.");
        return;
      }
      if (res.status === 402) {
        toast.error("AI credits exhausted. Add credits in Settings → Workspace.");
        return;
      }
      const json = (await res.json().catch(() => null)) as {
        result?: AiEstimate;
        fallback?: boolean;
      } | null;
      if (!json?.result) {
        toast.error("AI couldn't read that image. Try another angle.");
        return;
      }
      setEstimate(json.result);
      setFallback(!!json.fallback);
      setName(json.result.name);
      setCalories(String(json.result.calories || ""));
      setNotes(json.result.notes || "");
      setEdited(false);
    } catch {
      toast.error("Network error. Try again.");
    } finally {
      setAnalyzing(false);
    }
  };

  const save = async () => {
    if (!name.trim()) {
      toast.error("Add a name");
      return;
    }
    setSaving(true);
    try {
      // Build a notes payload that preserves macros + confidence + edit marker
      const macroLine = estimate
        ? `P${estimate.protein_g}g · C${estimate.carbs_g}g · F${estimate.fats_g}g`
        : "";
      const conf = estimate ? `[${estimate.confidence}]` : "";
      const editMark = edited ? " (edited)" : "";
      const userNote = notes.trim();
      const finalNotes = [conf, macroLine, userNote && `— ${userNote}${editMark}`]
        .filter(Boolean)
        .join(" ");

      const created = await addFoodEntry({
        name: name.trim(),
        calories: calories ? Math.max(0, Math.min(10000, Number(calories))) : null,
        notes: finalNotes,
        meal_time: mealTime,
        eaten_on: todayISO,
      });
      onSaved(created);
      toast.success("Logged from photo");
      reset();
    } catch {
      toast.error("Could not save entry");
    } finally {
      setSaving(false);
    }
  };

  // ===== Empty state: two trigger buttons =====
  if (!imageUrl) {
    return (
      <div data-tutorial="food-photo" className="grid grid-cols-2 gap-2">
        <input
          ref={camRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={() => camRef.current?.click()}
          className="card-iron p-3 flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-75"
        >
          <Camera size={16} style={{ color: "var(--color-ember)" }} />
          <span className="text-stencil text-[11px] tracking-[0.2em]">PHOTO</span>
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="card-iron p-3 flex items-center justify-center gap-2 active:scale-[0.97] transition-transform duration-75"
        >
          <ImagePlus size={16} style={{ color: "var(--color-ember)" }} />
          <span className="text-stencil text-[11px] tracking-[0.2em]">UPLOAD</span>
        </button>
      </div>
    );
  }

  const conf = estimate ? CONFIDENCE_STYLES[estimate.confidence] : null;

  // ===== Preview + analysis / review =====
  return (
    <div className="card-iron p-3 space-y-3" data-tutorial="food-photo-review">
      <div className="relative rounded-xl overflow-hidden">
        <img
          src={imageUrl}
          alt="Meal preview"
          className="w-full max-h-64 object-cover"
        />
        <button
          type="button"
          onClick={reset}
          aria-label="Cancel"
          className="absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition-transform duration-75"
          style={{ background: "oklch(0.13 0.005 270 / 0.85)", color: "white" }}
        >
          <X size={14} />
        </button>
      </div>

      {analyzing ? (
        <div className="flex items-center gap-2 text-mono text-[12px] text-muted-foreground py-2">
          <Loader2 size={14} className="animate-spin" />
          Analyzing meal…
        </div>
      ) : estimate ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles size={12} style={{ color: "var(--color-ember)" }} />
              <span
                className="text-stencil text-[10px] tracking-[0.2em]"
                style={{ color: "var(--color-ember)" }}
              >
                {fallback ? "BEST GUESS" : "AI ESTIMATE"}
              </span>
            </div>
            {conf && (
              <span
                className="text-stencil text-[9px] tracking-[0.2em] px-2 py-0.5 rounded-full"
                style={{ background: conf.bg, color: conf.fg }}
              >
                {conf.label}
              </span>
            )}
          </div>

          {estimate.confidence === "low" && estimate.clarifying_question && (
            <div
              className="rounded-xl p-3 space-y-2"
              style={{
                background: "oklch(0.20 0.05 35 / 0.5)",
                border: "1px solid oklch(0.35 0.08 35)",
              }}
            >
              <div className="text-mono text-[12px]">{estimate.clarifying_question}</div>
              <div className="flex gap-2">
                <input
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Your answer…"
                  maxLength={200}
                  className="flex-1 card-iron px-3 py-2 outline-none focus:ember-glow text-[13px]"
                />
                <button
                  type="button"
                  onClick={() => imageUrl && answer.trim() && analyze(imageUrl, answer.trim())}
                  disabled={!answer.trim()}
                  className="rounded-lg px-3 py-2 text-stencil text-[10px] tracking-[0.2em] active:scale-[0.97] transition-transform duration-75 disabled:opacity-40"
                  style={{ background: "var(--color-ember)", color: "oklch(0.13 0.005 270)" }}
                >
                  REFINE
                </button>
              </div>
            </div>
          )}

          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setEdited(true);
            }}
            maxLength={200}
            placeholder="Meal name"
            className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base"
          />

          <div className="grid grid-cols-2 gap-2">
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              value={calories}
              onChange={(e) => {
                setCalories(e.target.value.replace(/[^0-9]/g, ""));
                setEdited(true);
              }}
              placeholder="kcal"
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

          {estimate.items?.length > 0 && (
            <div
              className="rounded-xl px-3 py-2 space-y-1"
              style={{ background: "oklch(0.16 0.008 270)" }}
            >
              <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
                DETECTED
              </div>
              {estimate.items.slice(0, 8).map((it, i) => (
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
              <div className="text-mono text-[11px] text-muted-foreground pt-1 border-t border-border">
                P {estimate.protein_g}g · C {estimate.carbs_g}g · F {estimate.fats_g}g
              </div>
            </div>
          )}

          {estimate.confidence === "low" && (
            <div className="text-mono text-[11px] text-muted-foreground">
              Confirm portions for better accuracy.
            </div>
          )}

          <textarea
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              setEdited(true);
            }}
            maxLength={1000}
            rows={2}
            placeholder="Notes (optional)"
            className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base resize-none"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => imageUrl && analyze(imageUrl)}
              className="rounded-xl px-4 py-3 active:scale-[0.97] transition-transform duration-75 flex items-center justify-center gap-2"
              style={{
                background: "oklch(0.18 0.008 270)",
                border: "1px solid oklch(0.30 0.01 270)",
              }}
            >
              <Sparkles size={14} />
              <span className="text-stencil text-[11px] tracking-[0.2em]">RETRY</span>
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="rounded-xl px-4 py-3 active:scale-[0.97] transition-transform duration-75 flex items-center justify-center gap-2 disabled:opacity-50"
              style={{
                background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
              }}
            >
              <Check size={14} strokeWidth={2.75} />
              <span className="text-stencil text-[11px] tracking-[0.2em]">
                {saving ? "SAVING…" : "SAVE"}
              </span>
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => imageUrl && analyze(imageUrl)}
          className="w-full rounded-xl px-4 py-3 active:scale-[0.97] transition-transform duration-75 flex items-center justify-center gap-2"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
        >
          <Sparkles size={14} strokeWidth={2.75} />
          <span className="text-stencil text-[11px] tracking-[0.2em]">ANALYZE</span>
        </button>
      )}
    </div>
  );
}
