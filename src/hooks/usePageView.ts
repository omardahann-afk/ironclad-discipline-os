import { useEffect } from "react";
import { useLocation } from "@tanstack/react-router";
import { logPageView } from "../lib/pageViews";

/**
 * Logs a single anonymous page view whenever the route path changes.
 * Currently scoped to landing + auth surfaces (the two pre-registration
 * surfaces) so we can compute visitor → registration conversion.
 */
const TRACKED_PATHS = new Set<string>(["/", "/auth"]);

export function usePageView() {
  const loc = useLocation();
  useEffect(() => {
    if (TRACKED_PATHS.has(loc.pathname)) {
      void logPageView(loc.pathname);
    }
  }, [loc.pathname]);
}
