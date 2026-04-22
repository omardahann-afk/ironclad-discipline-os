/**
 * Derive a compact "what is the operator looking at right now?" snapshot
 * for the chat AI, purely from the URL + small bits of client state.
 *
 * The snapshot intentionally lists REAL button labels that exist in the
 * matching screen so the AI can cite them verbatim ("tap **End session**")
 * instead of inventing controls.
 *
 * Keeping this derivation in one place (rather than wiring every screen
 * into a global store) keeps the blast radius tiny and avoids re-render
 * loops in the router.
 */
import type { ActionResult } from "./actionLog";

export type SessionState = "live" | "paused" | "ended" | "none";

export type UiContext = {
  /** raw pathname, e.g. "/livecoach" */
  route: string;
  /** human-readable screen label, e.g. "Live Coach — mode chooser" */
  screenName: string;
  /** primary actions visible on the current screen, by visible label */
  visibleActions: string[];
  /** primary tab/section if the screen has them */
  selectedTab: string | null;
  /** true if the operator is on a saved-report view */
  isReportView: boolean;
  /** report id when on /livecoach/report/:id */
  reportId: string | null;
  /** rough live-session phase derived from URL + recent actions */
  sessionState: SessionState;
};

/**
 * Map a pathname to a screen description. Centralised so the AI's "App map"
 * always agrees with reality.
 */
export function describeRoute(pathname: string): {
  screenName: string;
  visibleActions: string[];
  selectedTab: string | null;
  isReportView: boolean;
  reportId: string | null;
} {
  // Normalise trailing slash.
  const path = pathname.replace(/\/+$/, "") || "/";

  // Report view: /livecoach/report/<id>
  const reportMatch = path.match(/^\/livecoach\/report\/([^/]+)$/);
  if (reportMatch) {
    return {
      screenName: "Live Coach — session report",
      visibleActions: ["Back", "Share report", "New session"],
      selectedTab: null,
      isReportView: true,
      reportId: reportMatch[1],
    };
  }

  if (path === "/livecoach/reports") {
    return {
      screenName: "Live Coach — past sessions",
      visibleActions: ["Open report", "Back to Live"],
      selectedTab: null,
      isReportView: false,
      reportId: null,
    };
  }

  switch (path) {
    case "/":
      return {
        screenName: "Landing",
        visibleActions: ["Enlist", "Sign in"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/auth":
      return {
        screenName: "Auth — sign in / sign up",
        visibleActions: ["Sign in", "Sign up", "Continue"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/onboarding":
      return {
        screenName: "Onboarding",
        visibleActions: ["Continue", "Back"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/home":
      return {
        screenName: "Home / dashboard",
        visibleActions: [
          "Lock-in",
          "Live Coach",
          "Chat",
          "Score",
          "Goals",
          "Nutrition",
          "Streak",
        ],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/lockin":
      return {
        screenName: "Daily Lock-in",
        visibleActions: ["Toggle goal complete", "Secure the day", "Back"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/score":
      return {
        screenName: "Score detail",
        visibleActions: ["Back to Home"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/streak":
      return {
        screenName: "Streak history",
        visibleActions: ["Back to Home"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/goals":
      return {
        screenName: "Goals editor",
        visibleActions: ["Edit goal", "Add goal", "Save", "Back"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/nutrition":
      return {
        screenName: "Nutrition tracker",
        visibleActions: ["Add meal", "Scan food", "Back"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/livecoach":
      return {
        screenName: "Live Coach — mode chooser",
        visibleActions: [
          "Train Live with IRONCLAD",
          "Manual Live Mode",
          "Past Sessions",
          "Back",
        ],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/chat":
      return {
        screenName: "AI Chat",
        visibleActions: ["Send", "Training preferences", "Back"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    case "/admin/analytics":
      return {
        screenName: "Admin — Analytics",
        visibleActions: ["Back to Home"],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
    default:
      return {
        screenName: path,
        visibleActions: [],
        selectedTab: null,
        isReportView: false,
        reportId: null,
      };
  }
}

/**
 * Infer live-session phase from the URL and the most recent action types.
 * - `/livecoach` + a recent "started_session"/"logged_set"/"switched_exercise"
 *   action with no later "ended_session" → `live`.
 * - "ended_session" within the last hour → `ended`.
 * - Otherwise `none`.
 *
 * Manual pause isn't a first-class state in either flow yet, so `paused` is
 * reserved for future use.
 */
export function inferSessionState(
  route: string,
  recentActions: ActionResult[]
): SessionState {
  const onLive = route.startsWith("/livecoach") && !route.startsWith("/livecoach/report");
  // Recent = last hour.
  const cutoff = Date.now() - 60 * 60 * 1000;
  const recent = recentActions.filter((a) => a.at >= cutoff);

  // Walk newest-first; first matching live verb wins.
  for (const a of recent) {
    if (a.type === "ended_session") return onLive ? "ended" : "none";
    if (
      a.type === "started_session" ||
      a.type === "logged_set" ||
      a.type === "switched_exercise"
    ) {
      return onLive ? "live" : "none";
    }
  }
  return "none";
}

export function buildUiContext(
  pathname: string,
  recentActions: ActionResult[]
): UiContext {
  const desc = describeRoute(pathname);
  return {
    route: pathname,
    screenName: desc.screenName,
    visibleActions: desc.visibleActions,
    selectedTab: desc.selectedTab,
    isReportView: desc.isReportView,
    reportId: desc.reportId,
    sessionState: inferSessionState(pathname, recentActions),
  };
}

/**
 * Compact, prompt-friendly serialisation of a single action result.
 * Keeps payload small — no nested objects, capped strings.
 */
export function summariseAction(a: ActionResult): {
  type: string;
  success: boolean;
  label: string;
  route: string;
  ageSeconds: number;
  error: string | null;
} {
  return {
    type: a.type.slice(0, 40),
    success: !!a.success,
    label: (a.label ?? a.type).slice(0, 80),
    route: (a.route ?? "").slice(0, 60),
    ageSeconds: Math.max(0, Math.round((Date.now() - a.at) / 1000)),
    error: a.error ? a.error.slice(0, 120) : null,
  };
}
