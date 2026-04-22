// Action-driven coach-mark overlay surfaced on first Home visit.
//
// Design rules (non-negotiable):
//  - Tooltip NEVER covers the highlighted element.
//  - Tooltip auto-positions: above if element is in lower half, below if upper.
//  - When `requireTap` is set, NEXT is hidden and the user must tap the
//    real element to advance. We listen on the element via capture phase so
//    the user's own tap both triggers the underlying action and progresses
//    the walkthrough — no fake clicks, no double-execution.
//  - If a target is missing on this viewport, that step is skipped.
//  - If positioning fails (no rect), we fall back to a centered bottom card
//    that does not cover any specific element.

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { AUTO_WALKTHROUGH_STEPS, type WalkthroughStep } from "../../lib/tutorialConfig";
import { markAutoWalkthroughComplete } from "../../lib/tutorialState";

type Rect = { top: number; left: number; width: number; height: number };
type Placement = "top" | "bottom" | "fallback";

const SPOTLIGHT_PAD = 8;
const TOOLTIP_GAP = 14;
const TOOLTIP_MAX_W = 360;
const TOOLTIP_EST_H = 200;
const SAFE_TOP = 24;
const SAFE_BOTTOM = 24;

function findTarget(target: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.querySelector(`[data-tutorial="${target}"]`) as HTMLElement | null;
}

export function AutoWalkthrough({ onFinish }: { onFinish: () => void }) {
  // Steps whose targets exist on this viewport.
  const steps = useMemo<WalkthroughStep[]>(() => {
    if (typeof document === "undefined") return AUTO_WALKTHROUGH_STEPS;
    return AUTO_WALKTHROUGH_STEPS.filter((s) => !!findTarget(s.target));
  }, []);

  const [idx, setIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [placement, setPlacement] = useState<Placement>("bottom");

  // Lock background scroll while overlay is up.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const finish = useCallback(() => {
    markAutoWalkthroughComplete();
    onFinish();
  }, [onFinish]);

  // No visible steps → mark done so we never spin again.
  useEffect(() => {
    if (steps.length === 0) finish();
  }, [steps.length, finish]);

  const step = steps[idx];

  const isFirst = idx === 0;
  const isLast = idx === steps.length - 1;

  const advance = useCallback(() => {
    if (isLast) finish();
    else setIdx((i) => i + 1);
  }, [isLast, finish]);

  const back = useCallback(() => {
    if (!isFirst) setIdx((i) => i - 1);
  }, [isFirst]);

  // Measure target + decide placement.
  useLayoutEffect(() => {
    if (!step) return;
    let raf = 0;
    const measure = () => {
      const el = findTarget(step.target);
      if (!el) {
        setRect(null);
        setPlacement("fallback");
        return;
      }
      el.scrollIntoView({ behavior: "auto", block: "center" });
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const next: Rect = { top: r.top, left: r.left, width: r.width, height: r.height };
        setRect(next);

        // Auto-placement: prefer the side with more vacant space, with a
        // minimum clearance for the tooltip. Honor explicit `prefer` only
        // when there is room; otherwise flip.
        const vh = window.innerHeight;
        const spaceAbove = next.top - SAFE_TOP;
        const spaceBelow = vh - (next.top + next.height) - SAFE_BOTTOM;
        const fitsAbove = spaceAbove >= TOOLTIP_EST_H + TOOLTIP_GAP;
        const fitsBelow = spaceBelow >= TOOLTIP_EST_H + TOOLTIP_GAP;

        let placed: Placement;
        if (step.prefer === "top" && fitsAbove) placed = "top";
        else if (step.prefer === "bottom" && fitsBelow) placed = "bottom";
        else if (fitsBelow) placed = "bottom";
        else if (fitsAbove) placed = "top";
        else placed = "fallback";
        setPlacement(placed);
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

  // Action gating: when `requireTap`, listen for a real click on the
  // target. Capture phase so we observe the user's tap without preventing
  // the underlying handler from running.
  useEffect(() => {
    if (!step?.requireTap) return;
    const el = findTarget(step.target);
    if (!el) return;
    const onTap = () => {
      // Defer one frame so the underlying action's state updates first.
      requestAnimationFrame(() => advance());
    };
    el.addEventListener("click", onTap, { capture: true, once: true });
    return () => el.removeEventListener("click", onTap, { capture: true } as EventListenerOptions);
  }, [step, advance]);

  if (!step) return null;

  // Compute tooltip top + arrow position.
  const vw = typeof window !== "undefined" ? window.innerWidth : 390;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  let tooltipTop = vh - TOOLTIP_EST_H - SAFE_BOTTOM;
  let tooltipLeft = vw / 2;
  let arrowSide: Placement = "top";
  let arrowLeftPx: number | null = null;

  if (rect && placement !== "fallback") {
    if (placement === "bottom") {
      tooltipTop = Math.min(
        vh - TOOLTIP_EST_H - SAFE_BOTTOM,
        rect.top + rect.height + TOOLTIP_GAP,
      );
      arrowSide = "top";
    } else {
      tooltipTop = Math.max(SAFE_TOP, rect.top - TOOLTIP_GAP - TOOLTIP_EST_H);
      arrowSide = "bottom";
    }
    // Arrow horizontal — center on element, clamped within tooltip.
    arrowLeftPx = rect.left + rect.width / 2;
  }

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
                x={rect.left - SPOTLIGHT_PAD}
                y={rect.top - SPOTLIGHT_PAD}
                width={rect.width + SPOTLIGHT_PAD * 2}
                height={rect.height + SPOTLIGHT_PAD * 2}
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

      {/* Block taps OUTSIDE the spotlight. The cutout area itself stays
          interactive because it's not covered by this element. */}
      {rect ? (
        <>
          <BlockerSlab top={0} left={0} right={0} height={rect.top - SPOTLIGHT_PAD} />
          <BlockerSlab
            top={rect.top + rect.height + SPOTLIGHT_PAD}
            left={0}
            right={0}
            bottom={0}
          />
          <BlockerSlab
            top={rect.top - SPOTLIGHT_PAD}
            left={0}
            width={rect.left - SPOTLIGHT_PAD}
            height={rect.height + SPOTLIGHT_PAD * 2}
          />
          <BlockerSlab
            top={rect.top - SPOTLIGHT_PAD}
            left={rect.left + rect.width + SPOTLIGHT_PAD}
            right={0}
            height={rect.height + SPOTLIGHT_PAD * 2}
          />
        </>
      ) : (
        // No target — full block; only the caption advances.
        <div className="absolute inset-0" />
      )}

      {/* Highlight border around target */}
      {rect && (
        <div
          className="absolute pointer-events-none rounded-2xl"
          style={{
            top: rect.top - SPOTLIGHT_PAD,
            left: rect.left - SPOTLIGHT_PAD,
            width: rect.width + SPOTLIGHT_PAD * 2,
            height: rect.height + SPOTLIGHT_PAD * 2,
            border: "1.5px solid var(--color-ember)",
            boxShadow:
              "0 0 0 4px oklch(0.72 0.20 55 / 0.18), 0 0 40px -4px oklch(0.72 0.20 55 / 0.7)",
            transition: "all 220ms cubic-bezier(0.2, 0.8, 0.2, 1)",
          }}
        />
      )}

      {/* Tooltip card — auto-positioned, never covers target */}
      <div
        className="absolute animate-fade-in"
        style={{
          top: tooltipTop,
          left: Math.max(
            12,
            Math.min(vw - 12 - TOOLTIP_MAX_W, tooltipLeft - TOOLTIP_MAX_W / 2),
          ),
          width: Math.min(TOOLTIP_MAX_W, vw - 24),
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Arrow */}
        {rect && placement !== "fallback" && arrowLeftPx !== null && (
          <Arrow
            side={arrowSide}
            // Arrow x relative to tooltip
            x={
              arrowLeftPx -
              Math.max(
                12,
                Math.min(vw - 12 - TOOLTIP_MAX_W, tooltipLeft - TOOLTIP_MAX_W / 2),
              )
            }
            tooltipWidth={Math.min(TOOLTIP_MAX_W, vw - 24)}
          />
        )}

        <div
          className="rounded-2xl p-5"
          style={{
            background:
              "linear-gradient(180deg, oklch(0.16 0.01 270) 0%, oklch(0.10 0.005 270) 100%)",
            border: "1px solid oklch(0.32 0.04 50)",
            boxShadow: "0 30px 60px -20px oklch(0 0 0 / 0.85)",
          }}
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

          <div className="text-display text-lg mt-2 leading-tight">{step.title}</div>
          <div className="text-mono text-[12px] text-muted-foreground mt-1.5 leading-relaxed">
            {step.description}
          </div>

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
            {!isFirst && (
              <button
                onClick={back}
                className="flex items-center gap-1.5 rounded-xl px-3.5 py-3 active:scale-[0.99] transition"
                style={{
                  background: "oklch(0.18 0.008 270)",
                  border: "1px solid oklch(0.30 0.01 270)",
                }}
              >
                <ArrowLeft size={14} />
                <span className="text-stencil text-[10px] tracking-[0.18em]">BACK</span>
              </button>
            )}

            {step.requireTap ? (
              <div
                className="flex-1 flex items-center justify-center gap-2 rounded-xl px-5 py-3"
                style={{
                  background: "oklch(0.18 0.04 50)",
                  border: "1px dashed var(--color-ember)",
                  color: "var(--color-ember)",
                }}
              >
                <span className="text-stencil text-xs tracking-[0.2em]">
                  {step.cta.toUpperCase()}
                </span>
              </div>
            ) : (
              <button
                onClick={advance}
                className="flex-1 flex items-center justify-between rounded-xl px-5 py-3 active:scale-[0.99] transition"
                style={{
                  background:
                    "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                  color: "oklch(0.13 0.005 270)",
                }}
              >
                <span className="text-stencil text-xs tracking-[0.2em]">
                  {isLast ? "DONE" : step.cta.toUpperCase()}
                </span>
                {isLast ? (
                  <Check size={16} strokeWidth={3} />
                ) : (
                  <ArrowRight size={16} strokeWidth={2.75} />
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Solid blocker rectangle that catches taps outside the spotlight. */
function BlockerSlab(props: {
  top?: number;
  left?: number;
  right?: number;
  bottom?: number;
  width?: number;
  height?: number;
}) {
  const { top, left, right, bottom, width, height } = props;
  return (
    <div
      className="absolute"
      style={{
        top,
        left,
        right,
        bottom,
        width,
        height,
        background: "transparent",
      }}
      aria-hidden="true"
    />
  );
}

/** Small triangular arrow pointing at the target. */
function Arrow({
  side,
  x,
  tooltipWidth,
}: {
  side: "top" | "bottom";
  x: number;
  tooltipWidth: number;
}) {
  // Clamp the arrow within the tooltip bounds.
  const clamped = Math.max(18, Math.min(tooltipWidth - 18, x));
  const baseStyle: React.CSSProperties = {
    position: "absolute",
    width: 0,
    height: 0,
    left: clamped - 8,
    borderLeft: "8px solid transparent",
    borderRight: "8px solid transparent",
  };
  if (side === "top") {
    // Tooltip is BELOW element → arrow on top edge pointing UP.
    return (
      <div
        style={{
          ...baseStyle,
          top: -7,
          borderBottom: "8px solid oklch(0.32 0.04 50)",
          filter: "drop-shadow(0 -1px 0 oklch(0.32 0.04 50))",
        }}
        aria-hidden="true"
      />
    );
  }
  // Tooltip is ABOVE element → arrow on bottom edge pointing DOWN.
  return (
    <div
      style={{
        ...baseStyle,
        bottom: -7,
        borderTop: "8px solid oklch(0.10 0.005 270)",
      }}
      aria-hidden="true"
    />
  );
}
