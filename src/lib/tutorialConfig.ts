// Central content config for the tutorial system.
//
// All tutorial copy follows the same structure:
//   • whatItIs       — one short line, no jargon
//   • whyItMatters   — one short line, the operator value
//   • whatToDoNext   — one short line, action-led
//
// Keep each line under ~70 chars. No paragraphs. No filler.

import type { FeatureTipKey, MiniTourKey } from "./tutorialState";

export type WalkthroughStep = {
  /** Stable selector matching a `data-tutorial="..."` attribute on the target. */
  target: string;
  title: string;
  whatItIs: string;
  whyItMatters: string;
  whatToDoNext: string;
  cta: string;
  requireTap?: boolean;
  prefer?: "top" | "bottom";
};

export const AUTO_WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    target: "home-control-center",
    title: "Your Control Center",
    whatItIs: "Your main dashboard for the day.",
    whyItMatters: "It surfaces what matters most right now.",
    whatToDoNext: "Start with your Next Move.",
    cta: "Show Me",
    prefer: "bottom",
  },
  {
    target: "home-ai-chat-top",
    title: "AI Coach — Top Right",
    whatItIs: "Your AI coach lives up here, always one tap away.",
    whyItMatters: "Ask it for a workout plan, then launch it as a live IRONCLAD session.",
    whatToDoNext: "Open it any time — try: \"Build me a 4-day strength plan.\"",
    cta: "Got It",
    prefer: "bottom",
  },
  {
    target: "home-next-move-action",
    title: "Your Next Move",
    whatItIs: "Your most important action right now.",
    whyItMatters: "Completing it moves your day forward.",
    whatToDoNext: "Tap EXECUTE NOW — or tap Continue below.",
    cta: "Continue",
    requireTap: true,
    prefer: "top",
  },
  {
    target: "home-coach",
    title: "AI Coach",
    whatItIs: "This is your AI coach.",
    whyItMatters: "Ask questions, build workouts, get a plan, start training.",
    whatToDoNext: "Tap here to open it.",
    cta: "Got It",
    prefer: "top",
  },
  {
    target: "nav-train",
    title: "Train",
    whatItIs: "Where you start workouts.",
    whyItMatters: "Live coaches you. Manual logs fast.",
    whatToDoNext: "Tap here when you're ready to train.",
    cta: "Got It",
    prefer: "top",
  },
  {
    target: "nav-track",
    title: "Track",
    whatItIs: "Where you log food and lifts.",
    whyItMatters: "Daily inputs power your progress.",
    whatToDoNext: "Open it to add an entry.",
    cta: "Continue",
    prefer: "top",
  },
  {
    target: "nav-progress",
    title: "Progress",
    whatItIs: "Your momentum over time.",
    whyItMatters: "Streaks and trends keep you honest.",
    whatToDoNext: "Open it to review your week.",
    cta: "Done",
    prefer: "top",
  },
];

export type FeatureTip = {
  key: FeatureTipKey;
  title: string;
  whatItIs: string;
  whyItMatters: string;
  whatToDoNext: string;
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
    | "logout"
    | "user"
    | "upload"
    | "watch"
    | "trend"
    | "flame"
    | "list"
    | "grid";
};

export const FEATURE_TIPS: Record<FeatureTipKey, FeatureTip> = {
  pastSessions: {
    key: "pastSessions",
    title: "Past Sessions",
    whatItIs: "Every workout you've completed.",
    whyItMatters: "Reviewing them shows what to push next.",
    whatToDoNext: "Open one to see your last performance.",
    cta: "Open a Session",
    icon: "history",
  },
  manualMode: {
    key: "manualMode",
    title: "Manual Mode",
    whatItIs: "Fast logging while you train.",
    whyItMatters: "You still get a full report at the end.",
    whatToDoNext: "Pick an exercise to begin.",
    cta: "Pick Exercise",
    icon: "hand",
  },
  trainLive: {
    key: "trainLive",
    title: "Live Coaching",
    whatItIs: "Real-time guidance while you train.",
    whyItMatters: "Use it when you want feedback in the rep.",
    whatToDoNext: "Start a live session.",
    cta: "Start Session",
    icon: "mic",
  },
  aiCoach: {
    key: "aiCoach",
    title: "AI Coach — Your Edge",
    whatItIs: "Chat with AI to build a plan and train live.",
    whyItMatters: "Ask for a workout, then launch it as a guided IRONCLAD session.",
    whatToDoNext: "Try: \"Build me a 4-day strength plan\" — then tap Begin Live Workout.",
    cta: "Open AI Coach",
    icon: "chat",
  },
  score: {
    key: "score",
    title: "Your Score",
    whatItIs: "Today's discipline rating out of 100.",
    whyItMatters: "It reflects what you executed.",
    whatToDoNext: "Raise it by completing your next move.",
    cta: "Got It",
    icon: "ring",
  },
  reports: {
    key: "reports",
    title: "Workout Reports",
    whatItIs: "A breakdown after each session.",
    whyItMatters: "Shows what worked and what to fix.",
    whatToDoNext: "Open one to review your last workout.",
    cta: "View Report",
    icon: "report",
  },
  schedule: {
    key: "schedule",
    title: "Training Schedule",
    whatItIs: "Your next 14 days of planned workouts.",
    whyItMatters: "Plans beat motivation. Lock the week.",
    whatToDoNext: "Tap a day to set the workout.",
    cta: "Edit Schedule",
    icon: "calendar",
  },
  food: {
    key: "food",
    title: "Food Diary",
    whatItIs: "Log meals manually or upload a photo.",
    whyItMatters: "AI can estimate the meal before you save it.",
    whatToDoNext: "Add a meal or upload a photo now.",
    cta: "Add Entry",
    icon: "utensils",
  },
  analytics: {
    key: "analytics",
    title: "Progress",
    whatItIs: "Your training trend over time.",
    whyItMatters: "Spot momentum or drop-off fast.",
    whatToDoNext: "Open the dashboard to review.",
    cta: "View Progress",
    icon: "chart",
  },
  weights: {
    key: "weights",
    title: "Weight Tracking",
    whatItIs: "The load you lift, per exercise.",
    whyItMatters: "Numbers prove you're getting stronger.",
    whatToDoNext: "Log your latest set to begin.",
    cta: "Log Weights",
    icon: "dumbbell",
  },
  logout: {
    key: "logout",
    title: "Account",
    whatItIs: "Manage your account and tutorials.",
    whyItMatters: "Sign out, replay tours, change settings.",
    whatToDoNext: "Open settings when you need them.",
    cta: "Open Settings",
    icon: "logout",
  },
  // Pass A additions
  track: {
    key: "track",
    title: "Track",
    whatItIs: "Where you log daily inputs.",
    whyItMatters: "Food + lifts feed every chart you'll see.",
    whatToDoNext: "Choose what you want to track.",
    cta: "Choose",
    icon: "grid",
  },
  weeklySummary: {
    key: "weeklySummary",
    title: "Weekly Summary",
    whatItIs: "How much you trained this week.",
    whyItMatters: "Quick check on consistency.",
    whatToDoNext: "Review your sessions and streak.",
    cta: "Got It",
    icon: "chart",
  },
  activityTrend: {
    key: "activityTrend",
    title: "Activity Trend",
    whatItIs: "Your workout momentum over time.",
    whyItMatters: "Spot rising progress or quiet drop-off.",
    whatToDoNext: "Check whether the bars are climbing.",
    cta: "Got It",
    icon: "trend",
  },
  streaks: {
    key: "streaks",
    title: "Streaks",
    whatItIs: "Your active days at a glance.",
    whyItMatters: "Streaks protect consistency.",
    whatToDoNext: "Train today to keep it alive.",
    cta: "Got It",
    icon: "flame",
  },
  recentActivity: {
    key: "recentActivity",
    title: "Recent Activity",
    whatItIs: "Your latest logged sessions.",
    whyItMatters: "Use it to look back and learn.",
    whatToDoNext: "Open a session to review.",
    cta: "Got It",
    icon: "list",
  },
  profile: {
    key: "profile",
    title: "Profile",
    whatItIs: "Your account home.",
    whyItMatters: "Settings, logout, and tutorial controls.",
    whatToDoNext: "Open it whenever you need to adjust.",
    cta: "Got It",
    icon: "user",
  },
  trainerMaterial: {
    key: "trainerMaterial",
    title: "Trainer Material",
    whatItIs: "Plans you upload or AI builds for you.",
    whyItMatters: "AI uses them to guide your live workout.",
    whatToDoNext: "Upload or ask AI to build one.",
    cta: "Upload Material",
    icon: "upload",
  },
  autoSync: {
    key: "autoSync",
    title: "Auto Sync",
    whatItIs: "Connect your watch to auto-track workouts.",
    whyItMatters: "Synced workouts update your progress, streaks, and graphs automatically.",
    whatToDoNext: "Tap here to connect.",
    cta: "Connect Device",
    icon: "watch",
  },
};

// ============= Mini Tours =============
//
// 2–3 step in-page tours that teach users HOW to use a major feature
// once they land on it for the first time. Each step targets a real
// `data-tutorial` selector. If the selector is missing on the current
// viewport the step is skipped safely.

export type MiniTourStep = {
  target: string;
  title: string;
  whatItIs: string;
  whyItMatters: string;
  whatToDoNext: string;
  requireTap?: boolean;
  prefer?: "top" | "bottom";
};

export type MiniTour = {
  key: MiniTourKey;
  steps: MiniTourStep[];
};

export const MINI_TOURS: Record<MiniTourKey, MiniTour> = {
  food: {
    key: "food",
    steps: [
      {
        target: "food-input",
        title: "Add Food",
        whatItIs: "Type a meal here for fast manual logging.",
        whyItMatters: "Capture it in seconds — no friction.",
        whatToDoNext: "Tap the field to start typing.",
        prefer: "bottom",
      },
      {
        target: "food-photo",
        title: "Upload a Meal Photo",
        whatItIs: "Take or upload a picture of your food.",
        whyItMatters: "AI estimates the meal so you can log faster.",
        whatToDoNext: "Tap Take Photo or Upload to try it.",
        prefer: "top",
      },
      {
        target: "food-list",
        title: "Build Your Log",
        whatItIs: "Saved meals appear here over time.",
        whyItMatters: "A simple journal keeps you consistent.",
        whatToDoNext: "Add an entry and watch it appear.",
        prefer: "top",
      },
    ],
  },
  weights: {
    key: "weights",
    steps: [
      {
        target: "weights-input",
        title: "Log a Lift",
        whatItIs: "Enter exercise + weight + reps.",
        whyItMatters: "Each set is a data point for progress.",
        whatToDoNext: "Fill the form to log your first set.",
        prefer: "bottom",
      },
      {
        target: "weights-history",
        title: "Watch Progress",
        whatItIs: "Your recent lifts and PRs.",
        whyItMatters: "Numbers prove you're getting stronger.",
        whatToDoNext: "Check back after a few sessions.",
        prefer: "top",
      },
    ],
  },
  progress: {
    key: "progress",
    steps: [
      {
        target: "progress-weekly",
        title: "Weekly Progress",
        whatItIs: "This week's training at a glance.",
        whyItMatters: "Quick check on consistency.",
        whatToDoNext: "Aim to hit your weekly goal.",
        prefer: "bottom",
      },
      {
        target: "progress-trend",
        title: "Activity Trend",
        whatItIs: "14 days of workout volume.",
        whyItMatters: "Spot momentum or drop-off fast.",
        whatToDoNext: "Watch the bars climb week over week.",
        prefer: "top",
      },
      {
        target: "progress-calendar",
        title: "Consistency",
        whatItIs: "Your active days for 28 days.",
        whyItMatters: "Streaks beat motivation.",
        whatToDoNext: "Keep the cells lit.",
        prefer: "top",
      },
    ],
  },
  train: {
    key: "train",
    steps: [
      {
        target: "nav-train",
        title: "Choose a Mode",
        whatItIs: "Live coaches you. Manual logs fast.",
        whyItMatters: "Pick the right mode for the moment.",
        whatToDoNext: "Tap Train to launch a session.",
        prefer: "top",
      },
    ],
  },
  chat: {
    key: "chat",
    steps: [
      {
        target: "chat-input",
        title: "Ask for Help",
        whatItIs: "Direct line to your AI coach.",
        whyItMatters: "Use it when you need direction.",
        whatToDoNext: "Type a question to start.",
        prefer: "top",
      },
      {
        target: "chat-input",
        title: "Ask for a Plan",
        whatItIs: "Ask AI to build a workout plan.",
        whyItMatters: "Plans become guided live workouts.",
        whatToDoNext: "Try: \"Build me a 4-day strength plan.\"",
        prefer: "top",
      },
      {
        target: "chat-begin-live",
        title: "Start Guided Training",
        whatItIs: "Launch a live workout from the plan.",
        whyItMatters: "AI guides you rep by rep.",
        whatToDoNext: "Tap Begin Live Workout.",
        prefer: "top",
      },
    ],
  },
  watchSync: {
    key: "watchSync",
    steps: [
      {
        target: "watch-sync-card",
        title: "Connect Your Watch",
        whatItIs: "Tap here to link your device.",
        whyItMatters: "Reduces manual logging.",
        whatToDoNext: "Tap Connect Watch to choose a provider.",
        prefer: "top",
      },
      {
        target: "progress-weekly",
        title: "Auto-Tracked Progress",
        whatItIs: "Synced workouts appear here automatically.",
        whyItMatters: "Your dashboard updates without manual entry.",
        whatToDoNext: "Open Progress to see synced totals.",
        prefer: "bottom",
      },
      {
        target: "progress-calendar",
        title: "Stay On Track",
        whatItIs: "Synced workouts count toward streaks and weekly goals.",
        whyItMatters: "Consistency is measured automatically.",
        whatToDoNext: "Keep your active days lit.",
        prefer: "top",
      },
    ],
  },
};
