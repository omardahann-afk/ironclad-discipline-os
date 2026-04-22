// 4-step coach-mark overlay surfaced on first Home visit.
// Targets are resolved by `data-tutorial="<id>"` attributes so steps
// can be reordered or skipped without breaking layout.
//
// Resilience rules:
//   - If a target element is missing on this viewport, skip the step.
//   - If ALL steps resolve to nothing, mark complete and unmount.
//   - Never block the app permanently — every dismissal marks it done.

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { AUTO_WALKTHROUGH_STEPS, type WalkthroughStep } from "../../lib/tutorialConfig";
import { markAutoWalkthroughComplete } from "../../lib/tutorialState";

type Rect = { top: number; left: number; width: number; height: number };

function findTarget(target: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.querySelector(`[data-tutorial="${target}"]`) as HTMLElement | null;
}

export function AutoWalkthrough({ onFinish }: { onFinish: () => void }) {
  // Filter out steps whose targets aren't currently mounted (e.g. on
  // a smaller viewport that hides the element).
  const steps = useMemo<WalkthroughStep[]>(() => {
    if (typeof document === "undefined") return AUTO_WALKTHROUGH_STEPS;
    return AUTO_WALKTHROUGH_STEPS.filter((s) => !!findTarget(s.target));
  }, []);

  const [idx, setIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);

  // Lock background scroll while overlay is up.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const finish = () => {
    markAutoWalkthroughComplete();
    onFinish();
  };

  // If no steps are visible at all, complete immediately.
  useEffect(() => {
    if (steps.length === 0) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps.length]);

  const step = steps[idx];

  useLayoutEffect(() => {
    if (!step) return;
    let raf = 0;
    const measure = () => {
      const el = findTarget(step.target);
      if (!el) {
        setRect(null);
        return;
      }
      el.scrollIntoView({ behavior: "auto", block: "center" });
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      });
    };
    measure();
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [idx, step]);

  if (!step) return null;

  const isFirst = idx === 0;
  const isLast = idx === steps.length - 1;

  const next = () => {
    if (isLast) finish();
    else setIdx(idx + 1);
  };
  const back = () => {
    if (!isFirst) setIdx(idx - 1);
  };

  // Caption placement
  const PAD = 14;
  const captionTop = (() => {
    if (typeof window === "undefined") return 100;
    if (!rect) return Math.max(80, window.innerHeight / 2 - 110);
    if (step.prefer === "top") {
      return Math.max(20, rect.top - PAD - 200);
    }
    return Math.min(window.innerHeight - 240, rect.top + rect.height + PAD);
  })();

  return (
    <div className="fixed inset-0 z-[80]" aria-modal="true" role="dialog">
      {/* Dim layer with cut-out */}
      <svg
        className="absolute inset-0 w-full h-full"
        style={{ pointerEvents: "none" }}
        aria-hidden="true"
      >
        <defs>
          <mask id="ic-tutorial-mask">
            <rect width="100%" height="100%" fill="white" />
            {rect && (
              <rect
                x={rect.left - 6}
                y={rect.top - 6}
                width={rect.width + 12}
                height={rect.height + 12}
                rx={16}
                ry={16}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          fill="oklch(0.06 0.005 270 / 0.78)"
          mask="url(#ic-tutorial-mask)"
        />
      </svg>

      {/* tap blocker — taps anywhere outside the caption advance */}
      <button
        onClick={next}
        aria-label="Next step"
        className="absolute inset-0 cursor-default"
        style={{ background: "transparent" }}
      />

      {/* Highlight border */}
      {rect && (
        <div
          className="absolute pointer-events-none rounded-2xl"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
            border: "1.5px solid var(--color-ember)",
            boxShadow:
              "0 0 0 4px oklch(0.72 0.20 55 / 0.18), 0 0 40px -4px oklch(0.72 0.20 55 / 0.7)",
            transition: "all 220ms cubic-bezier(0.2, 0.8, 0.2, 1)",
          }}
        />
      )}

      {/* Caption card */}
      <div
        className="absolute left-1/2 -translate-x-1/2 w-[min(92vw,420px)] rounded-2xl p-5 animate-fade-in"
        style={{
          top: captionTop,
          background:
            "linear-gradient(180deg, oklch(0.16 0.01 270) 0%, oklch(0.10 0.005 270) 100%)",
          border: "1px solid oklch(0.32 0.04 50)",
          boxShadow: "0 30px 60px -20px oklch(0 0 0 / 0.85)",
        }}
        // Prevent clicks on the caption from bubbling to the tap blocker.
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div
            className="text-stencil text-[10px] tracking-[0.25em]"
            style={{ color: "var(--color-ember)" }}
          >
            {String(idx + 1).padStart(2, "0")} / {String(steps.length).padStart(2, "0")}
          </div>
          <button
            onClick={finish}
            className="text-stencil text-[10px] text-muted-foreground active:scale-95"
          >
            SKIP
          </button>
        </div>

        <div className="text-display text-xl mt-2 leading-tight">{step.title}</div>
        <div className="text-mono text-[12px] text-muted-foreground mt-2 leading-relaxed">
          {step.description}
        </div>
        {step.next && (
          <div
            className="text-stencil text-[9px] mt-3 tracking-[0.2em]"
            style={{ color: "var(--color-ember)" }}
          >
            {step.next}
          </div>
        )}

        {/* progress dots */}
        <div className="mt-4 flex gap-1.5">
          {steps.map((_, i) => (
            <div
              key={i}
              className="h-1 flex-1 rounded-full transition-colors"
              style={{
                background:
                  i <= idx ? "var(--color-ember)" : "oklch(0.25 0.008 270)",
              }}
            />
          ))}
        </div>

        {/* nav row */}
        <div className="mt-4 flex items-center gap-2">
          <button
            onClick={back}
            disabled={isFirst}
            className="flex items-center gap-1.5 rounded-xl px-3.5 py-3 active:scale-[0.99] transition disabled:opacity-40"
            style={{
              background: "oklch(0.18 0.008 270)",
              border: "1px solid oklch(0.30 0.01 270)",
            }}
          >
            <ArrowLeft size={14} />
            <span className="text-stencil text-[10px] tracking-[0.18em]">BACK</span>
          </button>
          <button
            onClick={next}
            className="flex-1 flex items-center justify-between rounded-xl px-5 py-3 active:scale-[0.99] transition"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <span className="text-stencil text-xs tracking-[0.2em]">
              {isLast ? "DONE" : "NEXT"}
            </span>
            {isLast ? <Check size={16} strokeWidth={3} /> : <ArrowRight size={16} strokeWidth={2.75} />}
          </button>
        </div>
      </div>
    </div>
  );
}
