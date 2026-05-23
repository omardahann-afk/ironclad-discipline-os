import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "../integrations/supabase/client";
import { useApp } from "../lib/store";
import { BrandMark } from "../components/Brand";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { state } = useApp();
  const navigate = useNavigate();
  const [authed, setAuthed] = useState<boolean | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setAuthed(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setAuthed(!!s));
    return () => sub.subscription.unsubscribe();
  }, []);

  // Imperative redirect — rendering <Navigate /> on every render triggers a
  // router commit loop ("Maximum update depth exceeded"). Exclude `navigate`
  // from deps: TanStack's useNavigate can return a fresh reference per commit.
  useEffect(() => {
    if (authed && state.onboarded) navigate({ to: "/home", replace: true });
    else if (authed && !state.onboarded) navigate({ to: "/onboarding", replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, state.onboarded]);

  if (authed === null) return null;
  if (authed) return null;

  return (
    <div className="min-h-dvh flex flex-col px-6 py-10 relative overflow-hidden">
      <div
        className="absolute inset-0 -z-10 opacity-60"
        style={{
          background:
            "radial-gradient(600px 400px at 50% 0%, oklch(0.72 0.20 55 / 0.18), transparent 70%)",
        }}
      />
      <BrandMark />

      <div className="flex-1 flex flex-col justify-center">
        <div className="text-stencil text-xs text-ember mb-6" style={{ color: "var(--color-ember)" }}>
          Discipline Operating System
        </div>
        <h1 className="text-display text-5xl leading-[1.05]">
          No one's coming.
          <br />
          <span style={{ color: "var(--color-ember)" }}>It was always you.</span>
        </h1>
        <p className="mt-6 text-base text-muted-foreground leading-relaxed">
          IRONCLAD is your daily accountability companion. Set the line. Hold it.
          Score every day out of 100. Keep the streak alive — or face the recovery.
        </p>

        <div className="mt-10 space-y-3">
          {[
            "Daily score out of 100",
            "AI companion that doesn't flatter you",
            "Critical goals. Real streaks. No participation trophies.",
          ].map((t) => (
            <div key={t} className="flex items-center gap-3 text-sm">
              <span
                className="inline-block w-1.5 h-1.5 rounded-full"
                style={{ background: "var(--color-ember)" }}
              />
              <span className="text-foreground/90">{t}</span>
            </div>
          ))}
        </div>
      </div>

      <Link
        to="/auth"
        className="mt-8 flex items-center justify-between rounded-2xl px-6 py-5 ember-glow"
        style={{
          background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
          color: "oklch(0.13 0.005 270)",
        }}
      >
        <span className="text-stencil text-sm">Begin Initiation</span>
        <ArrowRight size={20} strokeWidth={2.5} />
      </Link>
      <p className="mt-4 text-center text-[11px] text-mono text-muted-foreground">
        v1.0 — built for operators
      </p>
    </div>
  );
}
