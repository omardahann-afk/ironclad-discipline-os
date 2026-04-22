// Shared tutorial overlay engine used by AutoWalkthrough + MiniTour.
//
// Design rules (non-negotiable):
//  - Tooltip NEVER covers the highlighted element (auto top/bottom).
//  - When `requireTap` is set, NEXT is hidden and the user must tap the
//    real element to advance. We listen on the element via capture phase
//    so the user's own tap both fires the underlying action and
//    progresses the tour — no fake clicks, no double execution.
//  - If a target is missing on this viewport, the step is skipped safely.
//  - Tooltip itself never blocks its own controls (pointer-events:auto on
//    the card, none on the SVG dim, transparent blockers around the cut-out).
//  - The Next/Back/Skip/Done buttons are debounced so a fast double-tap
//    cannot advance two steps at once.
//  - On route change the tour closes safely.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useLocation } from "@tanstack/react-router";

export type OverlayStep = {
  target: string;
  title: string;
  whatItIs: string;
  whyItMatters: string;
  whatToDoNext: string;
  cta?: string;
  requireTap?: boolean;
  prefer?: "top" | "bottom";
};

type Rect = { top: number; left: number; width: number; height: number };
type Placement = "top" | "bottom" | "fallback";

const SPOTLIGHT_PAD = 8;
const TOOLTIP_GAP = 14;
const TOOLTIP_MAX_W = 360;
const TOOLTIP_EST_H = 260;
const SAFE_TOP = 24;
const SAFE_BOTTOM = 24;
const TAP_DEBOUNCE_MS = 350;

function findTarget(target: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return document.querySelector(`[data-tutorial="${target}"]`) as HTMLElement | null;
}

export function TutorialOverlay({
  steps: rawSteps,
  onFinish,
  closeOnRouteChange = true,
}: {
  steps: OverlayStep[];
  onFinish: () => void;
  closeOnRouteChange?: boolean;
}) {
  const loc = useLocation();
  const startPath = useRef(loc.pathname);
  
  const steps = useMemo<OverlayStep[]>(() => {
    if (typeof document === "undefined") return rawSteps;
    return rawSteps;
  }, [rawSteps]);

  const [idx, setIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [placement, setPlacement] = useState<Placement>("bottom");
  // Debounce ONLY the manual Next/Back buttons. The requireTap auto-advance
  // path uses its own latch so it can't get blocked by a stale button tap.
  const lastBtnTapRef = useRef(0);
  const advancingRef = useRef(false);

  useEffect(() => {
    if (!closeOnRouteChange) return;
    if (loc.pathname !== startPath.current) {
      onFinish();
    }
  }, [loc.pathname, closeOnRouteChange, onFinish]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const finish = useCallback(() => {
    onFinish();
  }, [onFinish]);

  useEffect(() => {
    if (steps.length === 0) finish();
  }, [steps.length, finish]);

  const step = steps[idx];
  const isFirst = idx === 0;
  const isLast = idx === steps.length - 1;

  const advance = useCallback(() => {
    if (advancingRef.current) return;
    const now = Date.now();
    if (now - lastBtnTapRef.current < TAP_DEBOUNCE_MS) return;
    lastBtnTapRef.current = now;
    advancingRef.current = true;
    if (isLast) {
      finish();
    } else {
      setIdx((i) => Math.min(i + 1, steps.length - 1));
    }
    // Release the latch on the next tick so a subsequent step can advance.
    setTimeout(() => {
      advancingRef.current = false;
    }, 50);
  }, [isLast, finish, steps.length]);

  const back = useCallback(() => {
    if (advancingRef.current) return;
    const now = Date.now();
    if (now - lastBtnTapRef.current < TAP_DEBOUNCE_MS) return;
    lastBtnTapRef.current = now;
    advancingRef.current = true;
    if (!isFirst) setIdx((i) => Math.max(0, i - 1));
    setTimeout(() => {
      advancingRef.current = false;
    }, 50);
  }, [isFirst]);

  useLayoutEffect(() => {
    if (!step) return;
    let raf = 0;
    let attempts = 0;
    const measure = () => {
      const el = findTarget(step.target);
      if (!el) {
        if (attempts++ < 8) {
          raf = requestAnimationFrame(measure);
          return;
        }
        setRect(null);
        setPlacement("fallback");
        return;
      }
      el.scrollIntoView({ behavior: "auto", block: "center" });
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const next: Rect = { top: r.top, left: r.left, width: r.width, height: r.height };
        setRect(next);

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

  // Auto-advance on real interaction with the highlighted target.
  // Uses its own debounce path so it never collides with the Next button.
  useEffect(() => {
    if (!step?.requireTap) return;
    const el = findTarget(step.target);
    if (!el) return;
    let fired = false;
    const onTap = () => {
      if (fired) return;
      fired = true;
      // Defer one frame so the underlying handler runs first, then advance.
      requestAnimationFrame(() => {
        if (advancingRef.current) return;
        advancingRef.current = true;
        if (isLast) finish();
        else setIdx((i) => Math.min(i + 1, steps.length - 1));
        setTimeout(() => {
          advancingRef.current = false;
        }, 50);
      });
    };
    el.addEventListener("click", onTap, { capture: true });
    el.addEventListener("touchend", onTap, { capture: true, passive: true });
    return () => {
      el.removeEventListener("click", onTap, { capture: true } as EventListenerOptions);
      el.removeEventListener("touchend", onTap, { capture: true } as EventListenerOptions);
    };
  }, [step, isLast, finish, steps.length]);

  if (!step) return null;

  const vw = typeof window !== "undefined" ? window.innerWidth : 390;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  let tooltipTop = vh - TOOLTIP_EST_H - SAFE_BOTTOM;
  const tooltipLeft = vw / 2;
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
    arrowLeftPx = rect.left + rect.width / 2;
  }

  const cardLeft = Math.max(
    12,
    Math.min(vw - 12 - TOOLTIP_MAX_W, tooltipLeft - TOOLTIP_MAX_W / 2),
  );
  const cardWidth = Math.min(TOOLTIP_MAX_W, vw - 24);

  // Compute 4 blocker rectangles around the spotlight so the highlighted
  // target stays truly interactive while the rest of the page is inert.
  // When there is no target (fallback), use a single full-screen blocker.
  const spotlight = rect
    ? {
        top: Math.max(0, rect.top - SPOTLIGHT_PAD),
        left: Math.max(0, rect.left - SPOTLIGHT_PAD),
        width: rect.width + SPOTLIGHT_PAD * 2,
        height: rect.height + SPOTLIGHT_PAD * 2,
      }
    : null;

  return (
    // Outer wrapper is pointer-events:none so taps pass through to the
    // page UNLESS a child blocker explicitly opts back in. This is what
    // keeps the highlighted target tappable through the spotlight hole.
    <div
      className="fixed inset-0 z-[80]"
      aria-modal="true"
      role="dialog"
      style={{ pointerEvents: "none" }}
    >
      {/* Visual dim — never receives events */}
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

      {/* Click-blockers: 4 transparent rects around the spotlight hole.
          They swallow taps that miss the highlighted control so the user
          can't accidentally interact with unrelated UI mid-tour. The
          spotlight area itself is left untouched and remains tappable. */}
      {spotlight ? (
        <>
          <div
            className="absolute"
            style={{
              top: 0,
              left: 0,
              right: 0,
              height: spotlight.top,
              pointerEvents: "auto",
            }}
            aria-hidden="true"
          />
          <div
            className="absolute"
            style={{
              top: spotlight.top + spotlight.height,
              left: 0,
              right: 0,
              bottom: 0,
              pointerEvents: "auto",
            }}
            aria-hidden="true"
          />
          <div
            className="absolute"
            style={{
              top: spotlight.top,
              left: 0,
              width: spotlight.left,
              height: spotlight.height,
              pointerEvents: "auto",
            }}
            aria-hidden="true"
          />
          <div
            className="absolute"
            style={{
              top: spotlight.top,
              left: spotlight.left + spotlight.width,
              right: 0,
              height: spotlight.height,
              pointerEvents: "auto",
            }}
            aria-hidden="true"
          />
        </>
      ) : (
        // Fallback: no target on this viewport — block the whole page so
        // the user is forced to interact with the tooltip controls.
        <div
          className="absolute inset-0"
          style={{ pointerEvents: "auto" }}
          aria-hidden="true"
        />
      )}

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

      <div
        className="absolute animate-fade-in"
        style={{
          top: tooltipTop,
          left: cardLeft,
          width: cardWidth,
          pointerEvents: "auto",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {rect && placement !== "fallback" && arrowLeftPx !== null && (
          <Arrow
            side={arrowSide}
            x={arrowLeftPx - cardLeft}
            tooltipWidth={cardWidth}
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
              type="button"
              onClick={finish}
              className="text-stencil text-[10px] text-muted-foreground active:scale-95 px-2 py-1 -mr-2"
            >
              SKIP
            </button>
          </div>

          <div className="text-display text-lg mt-2 leading-tight">{step.title}</div>

          <div className="mt-3 space-y-1.5">
            <Line label="WHAT" text={step.whatItIs} />
            <Line label="WHY" text={step.whyItMatters} />
            <Line label="DO" text={step.whatToDoNext} accent />
          </div>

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

          <div className="mt-4 flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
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
              // Action-required step: no fake Next. The user taps the real
              // highlighted control and we auto-advance. We still show a
              // small "Skip Step" escape hatch so the user is never trapped
              // (target missing on this viewport, accessibility tools, etc.)
              <div className="flex-1 flex items-stretch gap-2">
                <div
                  className="flex-1 flex items-center justify-center gap-2 rounded-xl px-4 py-3"
                  style={{
                    background: "oklch(0.18 0.04 50)",
                    border: "1px dashed var(--color-ember)",
                    color: "var(--color-ember)",
                  }}
                >
                  <span className="text-stencil text-xs tracking-[0.2em]">
                    {(step.cta || "Tap the button").toUpperCase()}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={advance}
                  aria-label="Skip this step"
                  className="rounded-xl px-3 py-3 active:scale-[0.99] transition"
                  style={{
                    background: "oklch(0.18 0.008 270)",
                    border: "1px solid oklch(0.30 0.01 270)",
                  }}
                >
                  <span className="text-stencil text-[10px] tracking-[0.18em] text-muted-foreground">
                    SKIP
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={advance}
                className="flex-1 flex items-center justify-between rounded-xl px-5 py-3 active:scale-[0.99] transition"
                style={{
                  background:
                    "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                  color: "oklch(0.13 0.005 270)",
                }}
              >
                <span className="text-stencil text-xs tracking-[0.2em]">
                  {isLast ? "DONE" : (step.cta || "Next").toUpperCase()}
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

function Line({ label, text, accent }: { label: string; text: string; accent?: boolean }) {
  return (
    <div className="flex items-start gap-2">
      <span
        className="text-stencil text-[9px] tracking-[0.2em] mt-[3px] shrink-0"
        style={{
          color: accent ? "var(--color-ember)" : "oklch(0.55 0.02 270)",
          minWidth: 28,
        }}
      >
        {label}
      </span>
      <span
        className="text-mono text-[12px] leading-relaxed"
        style={{
          color: accent ? "oklch(0.96 0.01 270)" : "oklch(0.78 0.01 270)",
        }}
      >
        {text}
      </span>
    </div>
  );
}

function Arrow({
  side,
  x,
  tooltipWidth,
}: {
  side: "top" | "bottom";
  x: number;
  tooltipWidth: number;
}) {
  const clamped = Math.max(18, Math.min(tooltipWidth - 18, x));
  const baseStyle: React.CSSProperties = {
    position: "absolute",
    width: 0,
    height: 0,
    left: clamped - 8,
    borderLeft: "8px solid transparent",
    borderRight: "8px solid transparent",
    pointerEvents: "none",
  };
  if (side === "top") {
    return (
      <div
        style={{
          ...baseStyle,
          top: -7,
          borderBottom: "8px solid oklch(0.32 0.04 50)",
        }}
        aria-hidden="true"
      />
    );
  }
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
