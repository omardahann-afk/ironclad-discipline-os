// Central content config for the tutorial system.
// Editing copy or adding new features should happen here, not inside
// component files. Keep copy short — 2-3 lines max per item.

import type { FeatureTipKey } from "./tutorialState";

export type WalkthroughStep = {
  /** Stable selector matching a `data-tutorial="..."` attribute on the target. */
  target: string;
  title: string;
  description: string;
  /** Optional micro-CTA hint surfaced under the description. */
  next?: string;
  /** Where to anchor the caption relative to the highlighted element. */
  prefer?: "top" | "bottom";
};

export const AUTO_WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    target: "home-control-center",
    title: "Your Control Center",
    description:
      "This is your main dashboard. It shows where you are and what to do next.",
    next: "Tap Next to continue",
    prefer: "bottom",
  },
  {
    target: "home-score",
    title: "Your Score",
    description:
      "This reflects your real execution. It moves based on what you actually complete.",
    prefer: "bottom",
  },
  {
    target: "home-next-move",
    title: "Your Next Move",
    description:
      "Focus on this first. The fastest way to move your day forward.",
    prefer: "top",
  },
  {
    target: "home-coach",
    title: "Your Coach",
    description:
      "Use this when you need direction, accountability, or a push to keep moving.",
    next: "Tap Done to start",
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
      "Your completed sessions live here. Open any one to review performance and track progress over time.",
    cta: "View Sessions",
    icon: "history",
  },
  manualMode: {
    key: "manualMode",
    title: "Manual Mode",
    description:
      "Use this when you want fast workout logging. You'll still get a full report at the end.",
    cta: "Start Manual Session",
    icon: "hand",
  },
  trainLive: {
    key: "trainLive",
    title: "Train Live",
    description:
      "This mode guides you in real time while you train. Log your work and get feedback as you go.",
    cta: "Start Live Coaching",
    icon: "mic",
  },
  aiCoach: {
    key: "aiCoach",
    title: "AI Coach",
    description:
      "Use this when you need advice, accountability, or direction. Built to help you act, not just chat.",
    cta: "Open Coach",
    icon: "chat",
  },
  score: {
    key: "score",
    title: "Your Score",
    description:
      "This shows how well your actions match your goals. Raise it by completing what matters.",
    cta: "Got It",
    icon: "ring",
  },
  reports: {
    key: "reports",
    title: "Workout Reports",
    description:
      "Reports break down what happened in your session, what went well, and what to improve next time.",
    cta: "View Report",
    icon: "report",
  },
};
