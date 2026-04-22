import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Image as ImageIcon, ArrowLeft, Trash2, Pencil, Check, X, Plus, Minus, Flame, Drumstick, Wheat, Droplet, Sparkles } from "lucide-react";
import { AuthGate } from "../components/AuthGate";
import { useApp, todayStr } from "../lib/store";
import { compressImage, totalsFor, type Meal, type MealItem, type NutritionEstimate } from "../lib/nutrition";
import { supabase } from "../integrations/supabase/client";

export const Route = createFileRoute("/nutrition")({
  head: () => ({
    meta: [
      { title: "Calorie Counter — IRONCLAD" },
      { name: "description", content: "Scan food, log macros, stay disciplined." },
    ],
  }),
  component: () => (
    <AuthGate>
      <Nutrition />
    </AuthGate>
  ),
});

function Nutrition() {
  const { state, setState } = useApp();
  const [analyzing, setAnalyzing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState<NutritionEstimate | null>(null);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  if (!state.onboarded) return <Navigate to="/" />;

  const today = todayStr();
  const meals = (state.meals ?? []).filter((m) => m.date === today);
  const totals = totalsFor(meals);

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setAnalyzing(true);
    setDraft(null);
    try {
      const dataUrl = await compressImage(file, 1024, 0.82);
      setPreviewUrl(dataUrl);
      const res = await fetch("/api/analyze-food", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl: dataUrl }),
      });
      if (res.status === 429) {
        toast.error("Rate limited. Wait a moment and retry.");
        setAnalyzing(false);
        return;
      }
      if (res.status === 402) {
        toast.error("AI credits exhausted. Top up to keep scanning.");
        setAnalyzing(false);
        return;
      }
      const json = await res.json().catch(() => null);
      if (!json?.result) {
        toast.error("Couldn't analyze. Try another photo.");
        setAnalyzing(false);
        return;
      }
      setDraft(json.result as NutritionEstimate);
      if (json.fallback) {
        toast("Estimate based on best-guess. Adjust freely.");
      }
    } catch (e) {
      console.error("[scan] failed", e);
      toast.error("Scan failed. Try again.");
    } finally {
      setAnalyzing(false);
    }
  };

  const saveDraft = async (estimate: NutritionEstimate) => {
    const meal: Meal = {
      id: crypto.randomUUID(),
      name: estimate.name,
      calories: Math.max(0, Math.round(estimate.calories)),
      protein_g: Math.max(0, Math.round(estimate.protein_g)),
      carbs_g: Math.max(0, Math.round(estimate.carbs_g)),
      fats_g: Math.max(0, Math.round(estimate.fats_g)),
      items: estimate.items,
      notes: estimate.notes,
      date: today,
      created_at: Date.now(),
    };
    setState((s) => ({ ...s, meals: [meal, ...(s.meals ?? [])] }));
    setDraft(null);
    setPreviewUrl(null);
    toast.success(`Logged: ${meal.name}`);
    // Progress signal — the operator started fueling. Soften any
    // escalation timer so the AI doesn't keep berating them mid-action.
    try {
      const { softenEscalation } = await import("../lib/escalation");
      softenEscalation(45);
      const { recordAction } = await import("../lib/actionLog");
      recordAction({
        type: "saved_meal",
        label: `Logged meal · ${meal.name}`,
        success: true,
      });
    } catch {
      /* non-critical */
    }
    // Persist
    const { data: sess } = await supabase.auth.getSession();
    const uid = sess.session?.user?.id;
    if (!uid) return;
    await supabase.from("meals").insert({
      id: meal.id,
      user_id: uid,
      name: meal.name,
      calories: meal.calories,
      protein_g: meal.protein_g,
      carbs_g: meal.carbs_g,
      fats_g: meal.fats_g,
      items: meal.items as any,
      notes: meal.notes,
      date: meal.date,
    } as any);
  };

  const deleteMeal = async (id: string) => {
    setState((s) => ({ ...s, meals: (s.meals ?? []).filter((m) => m.id !== id) }));
    toast("Meal removed.");
    await supabase.from("meals").delete().eq("id", id);
  };

  const updateMeal = async (m: Meal) => {
    setState((s) => ({
      ...s,
      meals: (s.meals ?? []).map((x) => (x.id === m.id ? m : x)),
    }));
    setEditingMeal(null);
    toast.success("Updated.");
    await supabase
      .from("meals")
      .update({
        name: m.name,
        calories: m.calories,
        protein_g: m.protein_g,
        carbs_g: m.carbs_g,
        fats_g: m.fats_g,
        items: m.items as any,
        notes: m.notes,
      } as any)
      .eq("id", m.id);
  };

  return (
    <div className="px-5 pt-8 pb-8">
      {/* header */}
      <div className="flex items-center gap-3">
        <Link to="/home" className="p-1 -ml-1">
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1">
          <div className="text-stencil text-[10px] text-muted-foreground">Fuel Log</div>
          <div className="text-display text-2xl leading-tight">Calorie Counter</div>
        </div>
      </div>

      {/* Daily totals */}
      <div className="mt-6 card-iron p-5">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-stencil text-[10px] text-muted-foreground">Today</div>
            <div className="text-display text-4xl tabular-nums leading-none mt-1">
              {totals.calories}
              <span className="text-sm text-muted-foreground"> kcal</span>
            </div>
          </div>
          <div className="text-mono text-[11px] text-muted-foreground">
            {meals.length} meal{meals.length === 1 ? "" : "s"}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          <MacroPill icon={<Drumstick size={12} />} label="Protein" value={totals.protein_g} unit="g" tint="oklch(0.74 0.16 150)" />
          <MacroPill icon={<Wheat size={12} />} label="Carbs" value={totals.carbs_g} unit="g" tint="oklch(0.78 0.18 75)" />
          <MacroPill icon={<Droplet size={12} />} label="Fats" value={totals.fats_g} unit="g" tint="oklch(0.72 0.20 55)" />
        </div>
      </div>

      {/* Scan buttons */}
      {!draft && !analyzing && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            onClick={() => cameraRef.current?.click()}
            className="rounded-2xl py-5 flex flex-col items-center gap-2 active:scale-[0.99] transition ember-glow"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <Camera size={22} strokeWidth={2.5} />
            <span className="text-stencil text-xs">Scan Food</span>
          </button>
          <button
            onClick={() => galleryRef.current?.click()}
            className="card-iron py-5 flex flex-col items-center gap-2 active:scale-[0.99] transition"
          >
            <ImageIcon size={22} />
            <span className="text-stencil text-xs">Upload</span>
          </button>
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
          />
        </div>
      )}

      {/* Analyzing state */}
      {analyzing && (
        <div className="mt-4 card-iron p-5 flex items-center gap-4">
          {previewUrl && (
            <img src={previewUrl} alt="Scanning" className="w-16 h-16 rounded-xl object-cover" />
          )}
          <div className="flex-1">
            <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
              Analyzing
            </div>
            <div className="text-display text-sm mt-0.5">Reading the plate…</div>
            <div className="mt-2 flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full pulse-dot" style={{ background: "var(--color-ember)" }} />
              <span className="w-1.5 h-1.5 rounded-full pulse-dot" style={{ background: "var(--color-ember)", animationDelay: "0.15s" }} />
              <span className="w-1.5 h-1.5 rounded-full pulse-dot" style={{ background: "var(--color-ember)", animationDelay: "0.3s" }} />
            </div>
          </div>
        </div>
      )}

      {/* Draft / edit-before-save */}
      {draft && !analyzing && (
        <DraftCard
          draft={draft}
          previewUrl={previewUrl}
          onCancel={() => {
            setDraft(null);
            setPreviewUrl(null);
          }}
          onSave={saveDraft}
          onChange={setDraft}
        />
      )}

      {/* Meals list */}
      <div className="mt-6 flex items-center justify-between">
        <div className="text-stencil text-xs">Today's Meals</div>
        <div className="text-mono text-xs text-muted-foreground">{meals.length}</div>
      </div>

      <div className="mt-3 space-y-2">
        {meals.length === 0 && (
          <div
            className="card-iron p-6 text-center"
            style={{ borderStyle: "dashed", borderColor: "oklch(0.32 0.04 50)" }}
          >
            <div className="text-display text-sm">No meals logged</div>
            <div className="text-xs text-muted-foreground mt-1">
              Tap Scan Food to capture your first meal
            </div>
          </div>
        )}
        {meals.map((m) => (
          <MealCard key={m.id} meal={m} onDelete={() => deleteMeal(m.id)} onEdit={() => setEditingMeal(m)} />
        ))}
      </div>

      {editingMeal && (
        <EditMealSheet
          meal={editingMeal}
          onClose={() => setEditingMeal(null)}
          onSave={updateMeal}
        />
      )}
    </div>
  );
}

function MacroPill({
  icon,
  label,
  value,
  unit,
  tint,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  unit: string;
  tint: string;
}) {
  return (
    <div
      className="rounded-xl p-2.5"
      style={{
        background: "oklch(0.21 0.008 270)",
        border: `1px solid color-mix(in oklab, ${tint} 25%, transparent)`,
      }}
    >
      <div className="flex items-center gap-1 text-stencil text-[9px] text-muted-foreground">
        <span style={{ color: tint }}>{icon}</span>
        {label}
      </div>
      <div className="text-display text-lg tabular-nums mt-0.5">
        {value}
        <span className="text-[10px] text-muted-foreground"> {unit}</span>
      </div>
    </div>
  );
}

function DraftCard({
  draft,
  previewUrl,
  onCancel,
  onSave,
  onChange,
}: {
  draft: NutritionEstimate;
  previewUrl: string | null;
  onCancel: () => void;
  onSave: (d: NutritionEstimate) => void;
  onChange: (d: NutritionEstimate) => void;
}) {
  const updateMacro = (k: keyof NutritionEstimate, delta: number) => {
    if (typeof draft[k] !== "number") return;
    onChange({ ...draft, [k]: Math.max(0, (draft[k] as number) + delta) } as NutritionEstimate);
  };
  const removeItem = (idx: number) => {
    onChange({ ...draft, items: draft.items.filter((_, i) => i !== idx) });
  };
  return (
    <div
      className="mt-4 rounded-2xl p-5 slide-up"
      style={{
        background: "linear-gradient(180deg, oklch(0.22 0.04 50) 0%, oklch(0.16 0.01 270) 60%)",
        border: "1px solid oklch(0.35 0.06 50)",
      }}
    >
      <div className="flex items-center gap-2">
        <Sparkles size={14} style={{ color: "var(--color-ember)" }} strokeWidth={2.5} />
        <span className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          AI Estimate
        </span>
      </div>

      {previewUrl && (
        <img
          src={previewUrl}
          alt="Scanned meal"
          className="mt-3 w-full max-h-48 object-cover rounded-xl"
        />
      )}

      <input
        value={draft.name}
        onChange={(e) => onChange({ ...draft, name: e.target.value })}
        className="mt-3 w-full bg-transparent text-display text-xl outline-none focus:underline"
      />

      <div className="mt-3 flex items-center gap-2">
        <button
          onClick={() => updateMacro("calories", -25)}
          className="p-1.5 rounded-lg"
          style={{ background: "oklch(0.22 0.008 270)" }}
        >
          <Minus size={14} />
        </button>
        <div className="flex-1 text-center">
          <div className="text-stencil text-[9px] text-muted-foreground">Calories</div>
          <div className="text-display text-3xl tabular-nums">
            {draft.calories}
            <span className="text-xs text-muted-foreground"> kcal</span>
          </div>
        </div>
        <button
          onClick={() => updateMacro("calories", 25)}
          className="p-1.5 rounded-lg"
          style={{ background: "oklch(0.22 0.008 270)" }}
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <MacroEditor label="Protein" value={draft.protein_g} onChange={(v) => onChange({ ...draft, protein_g: v })} tint="oklch(0.74 0.16 150)" />
        <MacroEditor label="Carbs" value={draft.carbs_g} onChange={(v) => onChange({ ...draft, carbs_g: v })} tint="oklch(0.78 0.18 75)" />
        <MacroEditor label="Fats" value={draft.fats_g} onChange={(v) => onChange({ ...draft, fats_g: v })} tint="oklch(0.72 0.20 55)" />
      </div>

      <div className="mt-4">
        <div className="text-stencil text-[9px] text-muted-foreground mb-1.5">Detected</div>
        <div className="space-y-1.5">
          {draft.items.map((it, i) => (
            <div
              key={i}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2"
              style={{ background: "oklch(0.18 0.006 270)" }}
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm truncate">{it.name}</div>
                <div className="text-mono text-[10px] text-muted-foreground">
                  {it.portion} · {it.calories} kcal
                </div>
              </div>
              <button onClick={() => removeItem(i)} className="p-1 text-muted-foreground hover:text-foreground">
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 text-mono text-[10px] text-muted-foreground italic">
        Estimated from image. Adjust if needed.
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          onClick={onCancel}
          className="card-iron py-3 text-stencil text-xs active:scale-[0.99] transition"
        >
          Discard
        </button>
        <button
          onClick={() => onSave(draft)}
          className="rounded-xl py-3 text-stencil text-xs active:scale-[0.99] transition flex items-center justify-center gap-1.5"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
        >
          <Check size={14} strokeWidth={3} />
          Log Meal
        </button>
      </div>
    </div>
  );
}

function MacroEditor({
  label,
  value,
  onChange,
  tint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  tint: string;
}) {
  return (
    <div
      className="rounded-xl p-2"
      style={{
        background: "oklch(0.18 0.006 270)",
        border: `1px solid color-mix(in oklab, ${tint} 25%, transparent)`,
      }}
    >
      <div className="text-stencil text-[9px] text-muted-foreground" style={{ color: tint }}>
        {label}
      </div>
      <div className="mt-1 flex items-center gap-1">
        <button
          onClick={() => onChange(Math.max(0, value - 5))}
          className="text-muted-foreground active:text-foreground"
        >
          <Minus size={11} />
        </button>
        <input
          type="number"
          value={value}
          onChange={(e) => onChange(Math.max(0, parseInt(e.target.value || "0", 10)))}
          className="flex-1 bg-transparent outline-none text-center text-display text-base tabular-nums w-full"
        />
        <button onClick={() => onChange(value + 5)} className="text-muted-foreground active:text-foreground">
          <Plus size={11} />
        </button>
      </div>
      <div className="text-center text-[9px] text-muted-foreground">g</div>
    </div>
  );
}

function MealCard({
  meal,
  onDelete,
  onEdit,
}: {
  meal: Meal;
  onDelete: () => void;
  onEdit: () => void;
}) {
  return (
    <div className="card-iron p-4">
      <div className="flex items-start gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: "oklch(0.22 0.008 270)", color: "var(--color-ember)" }}
        >
          <Flame size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-display truncate">{meal.name}</div>
          <div className="text-mono text-[11px] text-muted-foreground">
            {meal.calories} kcal · P {meal.protein_g}g · C {meal.carbs_g}g · F {meal.fats_g}g
          </div>
        </div>
        <button onClick={onEdit} className="p-1.5 text-muted-foreground active:text-foreground">
          <Pencil size={14} />
        </button>
        <button onClick={onDelete} className="p-1.5 text-muted-foreground active:text-destructive">
          <Trash2 size={14} />
        </button>
      </div>
      {meal.items.length > 0 && (
        <div className="mt-2 pl-13 text-xs text-muted-foreground truncate">
          {meal.items.map((i) => i.name).join(" · ")}
        </div>
      )}
    </div>
  );
}

function EditMealSheet({
  meal,
  onClose,
  onSave,
}: {
  meal: Meal;
  onClose: () => void;
  onSave: (m: Meal) => void;
}) {
  const [draft, setDraft] = useState<Meal>(meal);
  const updateItem = (i: number, item: MealItem) => {
    setDraft({ ...draft, items: draft.items.map((x, idx) => (idx === i ? item : x)) });
  };
  const removeItem = (i: number) => {
    setDraft({ ...draft, items: draft.items.filter((_, idx) => idx !== i) });
  };
  const addItem = () => {
    setDraft({
      ...draft,
      items: [...draft.items, { name: "Item", portion: "1 serving", calories: 100 }],
    });
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl p-6 max-h-[85vh] overflow-y-auto slide-up"
        style={{
          background: "linear-gradient(180deg, oklch(0.16 0.008 270) 0%, oklch(0.11 0.005 270) 100%)",
          border: "1px solid oklch(0.30 0.01 270)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full" style={{ background: "oklch(0.35 0.01 270)" }} />
        <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
          Edit Meal
        </div>
        <input
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          className="mt-1 w-full bg-transparent text-display text-2xl outline-none border-b border-border pb-1"
        />
        <div className="mt-4 flex items-center gap-2">
          <button
            onClick={() => setDraft({ ...draft, calories: Math.max(0, draft.calories - 25) })}
            className="p-1.5 rounded-lg"
            style={{ background: "oklch(0.22 0.008 270)" }}
          >
            <Minus size={14} />
          </button>
          <div className="flex-1 text-center">
            <div className="text-stencil text-[9px] text-muted-foreground">Calories</div>
            <input
              type="number"
              value={draft.calories}
              onChange={(e) => setDraft({ ...draft, calories: Math.max(0, parseInt(e.target.value || "0", 10)) })}
              className="w-full bg-transparent outline-none text-center text-display text-3xl tabular-nums"
            />
          </div>
          <button
            onClick={() => setDraft({ ...draft, calories: draft.calories + 25 })}
            className="p-1.5 rounded-lg"
            style={{ background: "oklch(0.22 0.008 270)" }}
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <MacroEditor label="Protein" value={draft.protein_g} onChange={(v) => setDraft({ ...draft, protein_g: v })} tint="oklch(0.74 0.16 150)" />
          <MacroEditor label="Carbs" value={draft.carbs_g} onChange={(v) => setDraft({ ...draft, carbs_g: v })} tint="oklch(0.78 0.18 75)" />
          <MacroEditor label="Fats" value={draft.fats_g} onChange={(v) => setDraft({ ...draft, fats_g: v })} tint="oklch(0.72 0.20 55)" />
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-stencil text-[9px] text-muted-foreground">Items</div>
            <button onClick={addItem} className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
              + Add item
            </button>
          </div>
          <div className="space-y-2">
            {draft.items.map((it, i) => (
              <div key={i} className="rounded-lg p-2" style={{ background: "oklch(0.18 0.006 270)" }}>
                <div className="flex gap-2">
                  <input
                    value={it.name}
                    onChange={(e) => updateItem(i, { ...it, name: e.target.value })}
                    className="flex-1 bg-transparent outline-none text-sm"
                  />
                  <button onClick={() => removeItem(i)} className="text-muted-foreground">
                    <X size={14} />
                  </button>
                </div>
                <div className="flex gap-2 mt-1">
                  <input
                    value={it.portion}
                    onChange={(e) => updateItem(i, { ...it, portion: e.target.value })}
                    className="flex-1 bg-transparent outline-none text-mono text-[11px] text-muted-foreground"
                    placeholder="Portion"
                  />
                  <input
                    type="number"
                    value={it.calories}
                    onChange={(e) =>
                      updateItem(i, { ...it, calories: Math.max(0, parseInt(e.target.value || "0", 10)) })
                    }
                    className="w-20 bg-transparent outline-none text-mono text-[11px] text-right"
                  />
                  <span className="text-mono text-[11px] text-muted-foreground">kcal</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button onClick={onClose} className="card-iron py-3 text-stencil text-xs">
            Cancel
          </button>
          <button
            onClick={() => onSave(draft)}
            className="rounded-xl py-3 text-stencil text-xs"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}
