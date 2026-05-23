import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "@tanstack/react-router";
import { supabase } from "../integrations/supabase/client";

/**
 * Wraps protected routes. While the session is being checked we render nothing
 * (no flash of login). Once known: signed in -> children, signed out -> /auth.
 *
 * Uses imperative navigation in an effect — rendering <Navigate /> on every
 * render triggers a router commit loop ("Maximum update depth exceeded").
 */
export function AuthGate({ children }: { children: React.ReactNode }) {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const navigate = useNavigate();
  const loc = useLocation();

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setAuthed(!!data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (alive) setAuthed(!!session);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (authed === false && loc.pathname !== "/auth") {
      navigate({ to: "/auth", replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  if (authed === null) {
    return (
      <div className="min-h-dvh flex items-center justify-center">
        <div className="flex gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "var(--color-ember)" }} />
          <span className="w-1.5 h-1.5 rounded-full animate-pulse [animation-delay:150ms]" style={{ background: "var(--color-ember)" }} />
          <span className="w-1.5 h-1.5 rounded-full animate-pulse [animation-delay:300ms]" style={{ background: "var(--color-ember)" }} />
        </div>
      </div>
    );
  }

  if (!authed) return null;

  return <>{children}</>;
}
