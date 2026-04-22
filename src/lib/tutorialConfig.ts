// Central content config for the tutorial system.
// Editing copy or adding new features should happen here, not inside
// component files. Keep copy short — 2-3 lines max per item.

import type { FeatureTipKey } from "./tutorialState";

export type WalkthroughStep = {
  /** Stable selector matching a `data-tutorial="..."` attribute on the target. */
  target: string;
  title: string;
  /** 1-2 short lines max. Action-driven, not descriptive. */
  description: string;
  /** CTA label on the primary button. */
  cta: string;
  /**
   * If true, the "Next" button is hidden and the user MUST tap the
   * highlighted element itself to advance. The walkthrough listens for
   * a click on the target and continues after the user's own tap fires.
   */
  requireTap?: boolean;
  /** Optional preferred placement; auto-position will override when needed. */
  prefer?: "top" | "bottom";
};

export const AUTO_WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    target: "home-control-center",
    title: "Your Control Center",
    description: "You don't need to learn everything. Start with one action.",
    cta: "Show Me What To Do",
    prefer: "bottom",
  },
  {
    target: "home-next-move-action",
    title: "Your Next Move",
    description: "Tap this to move your day forward.",
    cta: "Tap the button",
    requireTap: true,
    prefer: "top",
  },
  {
    target: "home-score",
    title: "That's How It Works",
    description: "You take action → it tracks → you improve.",
    cta: "Continue",
    prefer: "bottom",
  },
  {
    target: "home-coach",
    title: "Your Coach",
    description: "Use this when you need direction or a push.",
    cta: "Got It",
    prefer: "top",
  },
];

export type FeatureTip = {
  key: FeatureTipKey;
  title: string;
  description: string;
  cta: string;
  icon?: "history" | "hand" | "mic" | "chat" | "ring" | "report";
};

export const FEATURE_TIPS: Record<FeatureTipKey, FeatureTip> = {
  pastSessions: {
    key: "pastSessions",
    title: "Past Sessions",
    description:
      "Your workouts are saved here. Open one to see what to improve next time.",
    cta: "Open a Session",
    icon: "history",
  },
  manualMode: {
    key: "manualMode",
    title: "Manual Mode",
    description:
      "Log your sets while you train. Start by picking an exercise.",
    cta: "Pick Exercise",
    icon: "hand",
  },
  trainLive: {
    key: "trainLive",
    title: "Train Live",
    description:
      "Get real-time guidance while training. Log as you go.",
    cta: "Start Session",
    icon: "mic",
  },
  aiCoach: {
    key: "aiCoach",
    title: "AI Coach",
    description:
      "Use this when you're stuck. It guides based on your behavior.",
    cta: "Open Coach",
    icon: "chat",
  },
  score: {
    key: "score",
    title: "Your Score",
    description:
      "This reflects your execution. Raise it by completing your next move.",
    cta: "Got It",
    icon: "ring",
  },
  reports: {
    key: "reports",
    title: "Reports",
    description:
      "See what worked and what to improve after each session.",
    cta: "View Report",
    icon: "report",
  },
};
