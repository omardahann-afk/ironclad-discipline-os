import { useEffect, useState } from "react";
import * as Lucide from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./ui/sheet";
import { useApp, type Goal } from "../lib/store";
import { Check, X, Trash2 } from "lucide-react";

const ICON_OPTIONS = [
  "Sunrise", "Moon", "Dumbbell", "Target", "BookOpen", "Droplets",
  "ShieldCheck", "Brain", "Heart", "Zap", "Flame", "Trophy",
  "Coffee", "Apple", "Bike", "Mountain", "Timer", "Crosshair",
];

const NEW_GOAL_ID = "__new__";

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24) || `goal-${Date.now().toString(36).slice(-5)}`
  );
}

export function GoalEditSheet({
  goalId,
  open,
  onClose,
}: {
  goalId: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const { state, setState } = useApp();
  const isNew = goalId === NEW_GOAL_ID;
  const goal = !isNew ? state.goals.find((g) => g.id === goalId) ?? null : null;

  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [weight, setWeight] = useState(10);
  const [critical, setCritical] = useState(false);
  const [icon, setIcon] = useState("Target");

  // Reset form when sheet opens
  useEffect(() => {
    if (!open) return;
    if (isNew) {
      setTitle("");
      setTarget("");
      setWeight(10);
      setCritical(false);
      setIcon("Target");
    } else if (goal) {
      setTitle(goal.title);
      setTarget(goal.target);
      setWeight(goal.weight);
      setCritical(goal.critical);
      setIcon(goal.icon);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goalId]);

  const save = () => {
    const cleanTitle = title.trim().slice(0, 60);
    if (!cleanTitle) return;
    const cleanTarget = target.trim().slice(0, 80);
    const w = Math.max(0, Math.min(50, weight));

    if (isNew) {
      const existingIds = new Set(state.goals.map((g) => g.id));
      let baseSlug = slugify(cleanTitle);
      let id = baseSlug;
      let n = 2;
      while (existingIds.has(id)) {
        id = `${baseSlug}-${n++}`;
      }
      const newGoal: Goal = {
        id,
        title: cleanTitle,
        target: cleanTarget,
        weight: w,
        critical,
        completed: false,
        icon,
      };
      setState((s) => ({ ...s, goals: [...s.goals, newGoal] }));
    } else if (goal) {
      setState((s) => ({
        ...s,
        goals: s.goals.map((g) =>
          g.id === goal.id
            ? { ...g, title: cleanTitle, target: cleanTarget, weight: w, critical, icon }
            : g
        ),
      }));
    }
    onClose();
  };

  const remove = () => {
    if (!goal) return;
    if (!confirm(`Delete "${goal.title}"? This can't be undone.`)) return;
    setState((s) => ({ ...s, goals: s.goals.filter((g) => g.id !== goal.id) }));
    onClose();
  };

  if (!isNew && !goal) return null;
  const Preview = (Lucide as any)[icon] ?? Lucide.Circle;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent
        side="bottom"
        className="max-w-md mx-auto rounded-t-3xl border-t border-border max-h-[92dvh] overflow-y-auto"
        style={{ background: "oklch(0.14 0.008 270)" }}
      >
        <SheetHeader>
          <SheetTitle className="text-display text-xl flex items-center justify-between">
            <span className="flex items-center gap-2">
              <span
                className="w-9 h-9 rounded-lg flex items-center justify-center"
                style={{
                  background: "oklch(0.72 0.20 55 / 0.18)",
                  color: "var(--color-ember)",
                }}
              >
                <Preview size={18} />
              </span>
              {isNew ? "New Goal" : "Edit Goal"}
            </span>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{ background: "oklch(0.22 0.008 270)" }}
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </SheetTitle>
        </SheetHeader>

        <div className="mt-5 space-y-4 pb-6">
          {/* Title */}
          <label className="block">
            <div className="text-stencil text-[10px] text-muted-foreground mb-1.5">
              Name <span style={{ color: "var(--color-ember)" }}>*</span>
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={60}
              autoFocus={isNew}
              className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base"
              placeholder="e.g. Wake-up"
            />
          </label>

          {/* Target */}
          <label className="block">
            <div className="text-stencil text-[10px] text-muted-foreground mb-1.5">
              Target / Timing
            </div>
            <input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              maxLength={80}
              className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base"
              placeholder="e.g. 05:30 — or — 60 min — or — 20 pages"
            />
          </label>

          {/* Weight */}
          <div className="card-iron p-4">
            <div className="flex items-center justify-between">
              <div className="text-stencil text-[10px] text-muted-foreground">Weight (points)</div>
              <div className="text-display text-xl tabular-nums">{weight}</div>
            </div>
            <input
              type="range"
              min={0}
              max={50}
              value={weight}
              onChange={(e) => setWeight(+e.target.value)}
              className="w-full mt-2 accent-[oklch(0.72_0.20_55)]"
            />
            <div className="flex justify-between text-mono text-[10px] text-muted-foreground mt-1">
              <span>0</span>
              <span>50</span>
            </div>
          </div>

          {/* Critical */}
          <button
            onClick={() => setCritical((c) => !c)}
            className="w-full card-iron p-4 flex items-center justify-between"
          >
            <div className="text-left">
              <div className="text-display text-base">Mark as Critical</div>
              <div className="text-xs text-muted-foreground mt-0.5">
                Fail day if not completed.
              </div>
            </div>
            <div
              className="w-12 h-7 rounded-full relative transition-colors"
              style={{
                background: critical ? "var(--color-ember)" : "oklch(0.30 0.01 270)",
              }}
            >
              <div
                className="absolute top-0.5 w-6 h-6 rounded-full bg-white transition-all"
                style={{ left: critical ? "calc(100% - 26px)" : "2px" }}
              />
            </div>
          </button>

          {/* Icon picker */}
          <div className="card-iron p-4">
            <div className="text-stencil text-[10px] text-muted-foreground mb-2">Icon</div>
            <div className="grid grid-cols-6 gap-2">
              {ICON_OPTIONS.map((name) => {
                const I = (Lucide as any)[name] ?? Lucide.Circle;
                const active = name === icon;
                return (
                  <button
                    key={name}
                    onClick={() => setIcon(name)}
                    className="aspect-square rounded-lg flex items-center justify-center"
                    style={{
                      background: active
                        ? "oklch(0.72 0.20 55 / 0.20)"
                        : "oklch(0.18 0.008 270)",
                      border: `1px solid ${
                        active ? "var(--color-ember)" : "oklch(0.28 0.01 270)"
                      }`,
                      color: active ? "var(--color-ember)" : "var(--color-iron)",
                    }}
                    aria-label={name}
                  >
                    <I size={18} />
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={save}
            disabled={!title.trim()}
            className="w-full mt-2 flex items-center justify-between rounded-2xl px-6 py-4 ember-glow disabled:opacity-50 disabled:ember-glow-none"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <span className="text-stencil text-sm">{isNew ? "Add Goal" : "Save Changes"}</span>
            <Check size={20} strokeWidth={2.5} />
          </button>

          {!isNew && goal && (
            <button
              onClick={remove}
              className="w-full flex items-center justify-center gap-2 rounded-2xl px-6 py-3 text-stencil text-[11px]"
              style={{
                background: "oklch(0.18 0.008 270)",
                border: "1px solid oklch(0.55 0.20 25 / 0.4)",
                color: "oklch(0.85 0.18 30)",
              }}
            >
              <Trash2 size={14} /> Delete Goal
            </button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
