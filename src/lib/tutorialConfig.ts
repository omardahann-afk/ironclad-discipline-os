// Central content config for the tutorial system.
import type { FeatureTipKey } from "./tutorialState";

export type WalkthroughStep = {
  /** Stable selector matching a `data-tutorial="..."` attribute on the target. */
  target: string;
  title: string;
  description: string;
  cta: string;
  requireTap?: boolean;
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
    target: "nav-live",
    title: "Training Modes",
    description: "Train Live for real-time coaching, or log manually as you go.",
    cta: "Got It",
    prefer: "top",
  },
  {
    target: "nav-progress",
    title: "Tracking",
    description: "Reports, weights, and progress live here. Your work, measured.",
    cta: "Continue",
    prefer: "top",
  },
  {
    target: "home-coach",
    title: "Your Coach",
    description: "Use this when you need direction or a push.",
    cta: "Done",
    prefer: "top",
  },
];

export type FeatureTip = {
  key: FeatureTipKey;
  title: string;
  description: string;
  cta: string;
  icon?:
    | "history"
    | "hand"
    | "mic"
    | "chat"
    | "ring"
    | "report"
    | "calendar"
    | "utensils"
    | "chart"
    | "dumbbell"
    | "logout";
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
    description: "Log your sets while you train. Start by picking an exercise.",
    cta: "Pick Exercise",
    icon: "hand",
  },
  trainLive: {
    key: "trainLive",
    title: "Train Live",
    description: "Get real-time guidance while training. Log as you go.",
    cta: "Start Session",
    icon: "mic",
  },
  aiCoach: {
    key: "aiCoach",
    title: "AI Coach",
    description: "Use this when you're stuck. It guides based on your behavior.",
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
    description: "See what worked and what to improve after each session.",
    cta: "View Report",
    icon: "report",
  },
  schedule: {
    key: "schedule",
    title: "Training Schedule",
    description: "Plan your workouts for the next days and stay consistent.",
    cta: "Edit Schedule",
    icon: "calendar",
  },
  food: {
    key: "food",
    title: "Food Diary",
    description: "Log what you eat or use it as a simple daily journal.",
    cta: "Add Entry",
    icon: "utensils",
  },
  analytics: {
    key: "analytics",
    title: "Progress",
    description: "Track your consistency and improvement over time.",
    cta: "View Progress",
    icon: "chart",
  },
  weights: {
    key: "weights",
    title: "Strength Progress",
    description: "Track the weights you use to see how you improve.",
    cta: "Log Weights",
    icon: "dumbbell",
  },
  logout: {
    key: "logout",
    title: "Account",
    description: "Manage your account and log out safely here.",
    cta: "Open Settings",
    icon: "logout",
  },
};
