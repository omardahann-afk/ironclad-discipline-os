import { useEffect, useLayoutEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { markWalkthroughSeen } from "../lib/onboardingState";

type Step = {
  selector: string;
  title: string;
  body: string;
  cta: string;
  /** Where the caption should appear relative to the highlighted element. */
  prefer?: "top" | "bottom";
};

const STEPS: Step[] = [
  {
    selector: "[data-tour='score']",
    title: "This is your control panel.",
    body: "If this drops, you slipped.",
    cta: "Next",
    prefer: "bottom",
  },
  {
    selector: "[data-tour='next-move']",
    title: "This tells you what to do next.",
    body: "No thinking. Just execute.",
    cta: "Next",
    prefer: "bottom",
  },
  {
    selector: "[data-tour='live']",
    title: "This is where you get pushed.",
    body: "Start here when you don't feel like it.",
    cta: "Next",
    prefer: "top",
  },
  {
    selector: "[data-tour='fuel']",
    title: "What you log affects your score.",
    body: "Garbage in = garbage output.",
    cta: "Next",
    prefer: "top",
  },
  {
    selector: "[data-tour='ai']",
    title: "This is your accountability.",
    body: "Use it when you're slipping.",
    cta: "Finish",
    prefer: "top",
  },
];

type Rect = { top: number; left: number; width: number; height: number };

export function Walkthrough({ onFinish }: { onFinish: () => void }) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const step = STEPS[stepIdx];

  // Lock body scroll while overlay is up.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useLayoutEffect(() => {
    let raf = 0;
    const measure = () => {
      const el = document.querySelector(step.selector) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }
      // Bring the element into view first so the spotlight isn't off-screen.
      el.scrollIntoView({ behavior: "auto", block: "center" });
      // Defer measurement until after scroll layout settles.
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
  }, [stepIdx, step.selector]);

  const next = () => {
    if (stepIdx < STEPS.length - 1) {
      setStepIdx(stepIdx + 1);
    } else {
      markWalkthroughSeen();
      onFinish();
    }
  };
  const skip = () => {
    markWalkthroughSeen();
    onFinish();
  };

  // Caption placement
  const PAD = 12;
  const captionTop = (() => {
    if (!rect) return 100;
    if (step.prefer === "top") {
      return Math.max(20, rect.top - PAD - 160);
    }
    return Math.min(window.innerHeight - 220, rect.top + rect.height + PAD);
  })();

  return (
    <div className="fixed inset-0 z-[80]" aria-modal="true" role="dialog">
      {/* Dim layer with cut-out via SVG mask for full coverage */}
      <svg
        className="absolute inset-0 w-full h-full"
        style={{ pointerEvents: "none" }}
        aria-hidden="true"
      >
        <defs>
          <mask id="ic-walk-mask">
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
          fill="oklch(0.06 0.005 270 / 0.82)"
          mask="url(#ic-walk-mask)"
        />
      </svg>

      {/* Click-blocker so taps don't fall through to underlying elements */}
      <button
        onClick={next}
        aria-label="Next step"
        className="absolute inset-0 cursor-default"
        style={{ background: "transparent" }}
      />

      {/* Glowing border around target */}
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
          background: "linear-gradient(180deg, oklch(0.16 0.01 270) 0%, oklch(0.10 0.005 270) 100%)",
          border: "1px solid oklch(0.32 0.04 50)",
          boxShadow: "0 30px 60px -20px oklch(0 0 0 / 0.85)",
        }}
      >
        <div className="flex items-center justify-between">
          <div className="text-stencil text-[10px] tracking-[0.25em]" style={{ color: "var(--color-ember)" }}>
            {String(stepIdx + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}
          </div>
          <button
            onClick={skip}
            className="text-stencil text-[10px] text-muted-foreground active:scale-95"
          >
            SKIP
          </button>
        </div>

        <div className="text-display text-xl mt-2 leading-tight">{step.title}</div>
        <div className="text-sm text-muted-foreground mt-1.5">{step.body}</div>

        {/* progress dots */}
        <div className="mt-4 flex gap-1.5">
          {STEPS.map((_, i) => (
            <div
              key={i}
              className="h-1 flex-1 rounded-full transition-colors"
              style={{
                background:
                  i <= stepIdx ? "var(--color-ember)" : "oklch(0.25 0.008 270)",
              }}
            />
          ))}
        </div>

        <button
          onClick={next}
          className="mt-4 w-full flex items-center justify-between rounded-xl px-5 py-3.5 active:scale-[0.99] transition"
          style={{
            background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
            color: "oklch(0.13 0.005 270)",
          }}
        >
          <span className="text-stencil text-xs tracking-[0.2em]">{step.cta.toUpperCase()}</span>
          <ArrowRight size={18} strokeWidth={2.75} />
        </button>
      </div>
    </div>
  );
}
