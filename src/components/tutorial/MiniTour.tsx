// Mini in-page tour, e.g. for Food / Weights / Progress / Chat.
// Driven by `useMiniTour` and the central tutorialConfig.MINI_TOURS.

import { useCallback } from "react";
import { MINI_TOURS } from "../../lib/tutorialConfig";
import { markMiniTourSeen, type MiniTourKey } from "../../lib/tutorialState";
import { TutorialOverlay, type OverlayStep } from "./TutorialOverlay";

export function MiniTour({
  tourKey,
  onFinish,
}: {
  tourKey: MiniTourKey;
  onFinish: () => void;
}) {
  const finish = useCallback(() => {
    markMiniTourSeen(tourKey);
    onFinish();
  }, [tourKey, onFinish]);

  const tour = MINI_TOURS[tourKey];
  const steps: OverlayStep[] = tour.steps.map((s) => ({
    target: s.target,
    title: s.title,
    whatItIs: s.whatItIs,
    whyItMatters: s.whyItMatters,
    whatToDoNext: s.whatToDoNext,
    requireTap: s.requireTap,
    prefer: s.prefer,
  }));

  return <TutorialOverlay steps={steps} onFinish={finish} closeOnRouteChange />;
}
