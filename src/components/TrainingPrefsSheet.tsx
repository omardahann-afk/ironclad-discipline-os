import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./ui/sheet";
import { useApp } from "../lib/store";

const GOALS = ["fat loss", "muscle gain", "discipline", "strength", "conditioning"];
const EXP = ["beginner", "intermediate", "advanced"];
const LOCS = ["gym", "home", "hybrid"];
const TIMES = [20, 30, 45, 60, 75];

export function TrainingPrefsSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { state, setState } = useApp();
  const [draft, setDraft] = useState(state.training);

  const save = () => {
    setState((s) => ({ ...s, training: draft }));
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="rounded-t-2xl max-h-[85dvh] overflow-y-auto"
        style={{ background: "oklch(0.13 0.005 270)", borderColor: "var(--color-border)" }}
      >
        <SheetHeader>
          <SheetTitle className="text-display text-base">TRAINING PREFERENCES</SheetTitle>
          <p className="text-mono text-[11px] text-muted-foreground">
            IRONCLAD uses these to build your programs.
          </p>
        </SheetHeader>

        <div className="space-y-5 mt-4">
          <Field label="GOAL">
            <ChipRow
              options={GOALS}
              value={draft.goal}
              onChange={(v) => setDraft((d) => ({ ...d, goal: v }))}
            />
          </Field>
          <Field label="EXPERIENCE">
            <ChipRow
              options={EXP}
              value={draft.experience}
              onChange={(v) => setDraft((d) => ({ ...d, experience: v }))}
            />
          </Field>
          <Field label="SESSION LENGTH">
            <ChipRow
              options={TIMES.map(String)}
              value={String(draft.sessionMinutes)}
              onChange={(v) => setDraft((d) => ({ ...d, sessionMinutes: parseInt(v, 10) || 45 }))}
              suffix="min"
            />
          </Field>
          <Field label="LOCATION">
            <ChipRow
              options={LOCS}
              value={draft.location}
              onChange={(v) => setDraft((d) => ({ ...d, location: v }))}
            />
          </Field>

          <button
            onClick={save}
            className="w-full py-3 rounded-xl text-display text-sm transition active:scale-[0.98]"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            SAVE
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="text-stencil text-[10px]" style={{ color: "var(--color-ember)" }}>
        {label}
      </div>
      {children}
    </div>
  );
}

function ChipRow({
  options,
  value,
  onChange,
  suffix,
}: {
  options: string[];
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = o === value;
        return (
          <button
            key={o}
            onClick={() => onChange(o)}
            className="text-mono text-[11px] px-3 py-1.5 rounded-full transition active:scale-95 capitalize"
            style={{
              background: active ? "oklch(0.62 0.22 40 / 0.22)" : "oklch(0.18 0.008 270)",
              border: `1px solid ${active ? "oklch(0.62 0.22 40 / 0.5)" : "oklch(0.32 0.01 270)"}`,
              color: active ? "oklch(0.92 0.05 60)" : "oklch(0.78 0.02 80)",
            }}
          >
            {o}
            {suffix ? ` ${suffix}` : ""}
          </button>
        );
      })}
    </div>
  );
}
