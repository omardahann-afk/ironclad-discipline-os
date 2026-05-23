// Premium bottom-sheet that explains a feature on first tap.
// Renders the structured 3-line copy (What it is / Why it matters / Do next).

import {
  ArrowRight,
  History,
  Hand,
  Mic,
  MessageSquare,
  Target,
  FileText,
  X,
  Calendar,
  UtensilsCrossed,
  LineChart,
  Dumbbell,
  LogOut,
  User,
  Upload,
  Watch,
  TrendingUp,
  Flame,
  List,
  LayoutGrid,
} from "lucide-react";
import { Sheet, SheetContent } from "../ui/sheet";
import { FEATURE_TIPS } from "../../lib/tutorialConfig";
import type { FeatureTipKey } from "../../lib/tutorialState";

const ICONS = {
  history: History,
  hand: Hand,
  mic: Mic,
  chat: MessageSquare,
  ring: Target,
  report: FileText,
  calendar: Calendar,
  utensils: UtensilsCrossed,
  chart: LineChart,
  dumbbell: Dumbbell,
  logout: LogOut,
  user: User,
  upload: Upload,
  watch: Watch,
  trend: TrendingUp,
  flame: Flame,
  list: List,
  grid: LayoutGrid,
} as const;

export function FeatureIntroSheet({
  open,
  featureKey,
  onClose,
  onConfirm,
}: {
  open: boolean;
  featureKey: FeatureTipKey;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const tip = FEATURE_TIPS[featureKey];
  const Icon = ICONS[tip.icon ?? "ring"];

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl border-t p-0 max-h-[85vh]"
        style={{
          background:
            "linear-gradient(180deg, oklch(0.16 0.012 270) 0%, oklch(0.10 0.006 270) 100%)",
          borderColor: "oklch(0.32 0.04 50)",
        }}
      >
        <div className="px-6 pt-3 pb-[max(env(safe-area-inset-bottom),20px)]">
          <div
            className="mx-auto mb-5 h-1 w-10 rounded-full"
            style={{ background: "oklch(0.35 0.01 270)" }}
          />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-3 right-4 w-9 h-9 rounded-full flex items-center justify-center active:scale-95 transition"
            style={{
              background: "oklch(0.18 0.008 270)",
              border: "1px solid oklch(0.30 0.01 270)",
            }}
          >
            <X size={14} className="text-muted-foreground" />
          </button>

          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{
              background: "oklch(0.18 0.04 50)",
              border: "1px solid var(--color-ember)",
              color: "var(--color-ember)",
            }}
          >
            <Icon size={20} strokeWidth={2.25} />
          </div>

          <div
            className="text-stencil text-[10px] tracking-[0.25em] mt-4"
            style={{ color: "var(--color-ember)" }}
          >
            QUICK INTRO
          </div>
          <h3 className="text-display text-[22px] mt-1.5 leading-tight">{tip.title}</h3>

          <div className="mt-4 space-y-2">
            <Line label="WHAT" text={tip.whatItIs} />
            <Line label="WHY" text={tip.whyItMatters} />
            <Line label="DO" text={tip.whatToDoNext} accent />
          </div>

          <button
            type="button"
            onClick={onConfirm}
            className="mt-6 w-full flex items-center justify-between rounded-2xl px-5 py-3.5 active:scale-[0.99] transition"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <span className="text-stencil text-xs tracking-[0.2em]">
              {tip.cta.toUpperCase()}
            </span>
            <ArrowRight size={16} strokeWidth={2.75} />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="mt-2 w-full text-stencil text-[10px] text-muted-foreground py-2 active:scale-95 transition"
          >
            DISMISS
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Line({ label, text, accent }: { label: string; text: string; accent?: boolean }) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        className="text-stencil text-[9px] tracking-[0.22em] mt-[3px] shrink-0"
        style={{
          color: accent ? "var(--color-ember)" : "oklch(0.55 0.02 270)",
          minWidth: 32,
        }}
      >
        {label}
      </span>
      <span
        className="text-mono text-[12.5px] leading-relaxed"
        style={{
          color: accent ? "oklch(0.96 0.01 270)" : "oklch(0.80 0.01 270)",
        }}
      >
        {text}
      </span>
    </div>
  );
}
