// Action-driven coach-mark overlay surfaced on first Home visit.
// Thin wrapper around the shared TutorialOverlay engine.

import { useCallback } from "react";
import { AUTO_WALKTHROUGH_STEPS } from "../../lib/tutorialConfig";
import { markAutoWalkthroughComplete } from "../../lib/tutorialState";
import { TutorialOverlay, type OverlayStep } from "./TutorialOverlay";

export function AutoWalkthrough({ onFinish }: { onFinish: () => void }) {
  const finish = useCallback(() => {
    markAutoWalkthroughComplete();
    onFinish();
  }, [onFinish]);

  const steps: OverlayStep[] = AUTO_WALKTHROUGH_STEPS.map((s) => ({
    target: s.target,
    title: s.title,
    whatItIs: s.whatItIs,
    whyItMatters: s.whyItMatters,
    whatToDoNext: s.whatToDoNext,
    cta: s.cta,
    requireTap: s.requireTap,
    advanceOnEvent: s.target === "home-next-move-action" ? "ironclad:tutorial-next-move-complete" : undefined,
    prefer: s.prefer,
  }));

  // The auto walkthrough spans Home only — close on route change so it
  // doesn't ghost over other screens.
  return <TutorialOverlay steps={steps} onFinish={finish} closeOnRouteChange />;
}
