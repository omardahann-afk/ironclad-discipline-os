// Reusable hooks for the tutorial system.
//
// `useAutoWalkthrough` decides whether the 4-step coach-mark overlay
// should auto-show on Home (only once per signed-in user, after the
// onboarding ritual is complete).
//
// `useFeatureTip` returns a guarded handler that intercepts the first
// tap on a feature, opens the FeatureIntroSheet, and continues to the
// underlying action only after the user dismisses or confirms.

import { useCallback, useEffect, useState } from "react";
import {
  hasCompletedAutoWalkthrough,
  hasSeenFeatureTip,
  hasSeenMiniTour,
  isTutorialPrimed,
  markFeatureTipSeen,
  primeTutorialUid,
  type FeatureTipKey,
  type MiniTourKey,
} from "../lib/tutorialState";

/** Subscribe to in-tab tutorial state changes (replay / reset). */
function useTutorialVersion(): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    const bump = () => setV((x) => x + 1);
    window.addEventListener("ironclad:tutorial-changed", bump);
    window.addEventListener("storage", bump);
    return () => {
      window.removeEventListener("ironclad:tutorial-changed", bump);
      window.removeEventListener("storage", bump);
    };
  }, []);
  return v;
}

/**
 * Decides if the auto walkthrough should be shown right now.
 * Waits for the user id to be primed so the per-user flag is read
 * against the right namespace.
 */
export function useAutoWalkthrough(opts: { enabled: boolean }): {
  show: boolean;
  dismiss: () => void;
} {
  const [show, setShow] = useState(false);
  const version = useTutorialVersion();

  useEffect(() => {
    if (!opts.enabled) {
      setShow(false);
      return;
    }
    let cancelled = false;
    const decide = async () => {
      if (!isTutorialPrimed()) await primeTutorialUid();
      if (cancelled) return;
      // Defer one frame so the page can paint its target elements first.
      requestAnimationFrame(() => {
        if (!cancelled) setShow(!hasCompletedAutoWalkthrough());
      });
    };
    decide();
    return () => {
      cancelled = true;
    };
  }, [opts.enabled, version]);

  const dismiss = useCallback(() => setShow(false), []);
  return { show, dismiss };
}

/**
 * Wrap any feature action with a first-tap explanation.
 * Returns:
 *   - `guard(action)` — call instead of the raw handler. On the first
 *     tap it opens the intro sheet; on subsequent taps it runs the
 *     action immediately.
 *   - `tipOpen` / `closeTip` / `confirmTip` — for binding to the sheet.
 *   - `tipKey` — the active key (or null if no sheet is queued).
 */
export function useFeatureTip(key: FeatureTipKey) {
  const version = useTutorialVersion();
  const [open, setOpen] = useState(false);
  // Action queued behind the sheet. Stored in a ref-like state so we can
  // run it on confirm without re-running React effects.
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  // Re-evaluate on tutorial state changes.
  const seen = (() => {
    void version;
    return hasSeenFeatureTip(key);
  })();

  const guard = useCallback(
    (action: () => void) => {
      if (seen) {
        action();
        return;
      }
      // Avoid double-show if the user mashes the button.
      setPendingAction(() => action);
      setOpen(true);
    },
    [seen, key],
  );

  const closeTip = useCallback(() => {
    markFeatureTipSeen(key);
    setOpen(false);
    setPendingAction(null);
  }, [key]);

  const confirmTip = useCallback(() => {
    markFeatureTipSeen(key);
    setOpen(false);
    const action = pendingAction;
    setPendingAction(null);
    // Run after the sheet closes so the modal animation isn't interrupted.
    if (action) requestAnimationFrame(() => action());
  }, [key, pendingAction]);

  return { guard, tipOpen: open, closeTip, confirmTip };
}

/**
 * Decides if a per-page mini tour should be shown. Fires once per user
 * per tour key. Waits for the tutorial uid to be primed and defers one
 * frame so target elements are mounted before measurement.
 */
export function useMiniTour(
  tourKey: MiniTourKey,
  opts: { enabled?: boolean; delayMs?: number } = {},
): { show: boolean; dismiss: () => void } {
  const { enabled = true, delayMs = 450 } = opts;
  const [show, setShow] = useState(false);
  const version = useTutorialVersion();

  useEffect(() => {
    if (!enabled) {
      setShow(false);
      return;
    }
    let cancelled = false;
    let timer: number | undefined;
    (async () => {
      if (!isTutorialPrimed()) await primeTutorialUid();
      if (cancelled) return;
      // Only fire when the auto walkthrough has been completed so the
      // user isn't ambushed by two tours stacked on top of each other.
      if (!hasCompletedAutoWalkthrough()) return;
      if (hasSeenMiniTour(tourKey)) return;
      timer = window.setTimeout(() => {
        if (!cancelled) setShow(true);
      }, delayMs);
    })();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [tourKey, enabled, delayMs, version]);

  const dismiss = useCallback(() => setShow(false), []);
  return { show, dismiss };
}
