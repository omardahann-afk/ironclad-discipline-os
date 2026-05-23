import { Link, Navigate } from "@tanstack/react-router";
import { ShieldAlert, ShieldCheck, Loader2 } from "lucide-react";
import { useState } from "react";
import { AuthGate } from "./AuthGate";
import { useIsAdmin } from "../lib/admin";
import { supabase } from "../integrations/supabase/client";

/**
 * Wraps a route in two layers of protection:
 * 1. AuthGate — redirects unauthenticated users to /auth.
 * 2. Admin role check — server-validated via the `user_roles` table.
 *
 * Non-admin operators see a clear "restricted" screen instead of a redirect
 * loop, which makes it obvious the route exists but they lack access.
 *
 * If no admin exists yet in the system, the screen offers a one-time
 * "claim command" action backed by the `claim_first_admin()` RPC. The RPC
 * itself enforces the "only when no admin exists" rule, so this is safe to
 * expose to any signed-in user.
 */
export function AdminGate({ children }: { children: React.ReactNode }) {
  return (
    <AuthGate>
      <AdminCheck>{children}</AdminCheck>
    </AuthGate>
  );
}

function AdminCheck({ children }: { children: React.ReactNode }) {
  const isAdmin = useIsAdmin();

  if (isAdmin === null) {
    return (
      <div className="min-h-dvh flex items-center justify-center px-6">
        <div className="text-stencil text-xs text-muted-foreground">Verifying clearance…</div>
      </div>
    );
  }

  if (isAdmin === false) {
    return <RestrictedScreen />;
  }

  return <>{children}</>;
}

function RestrictedScreen() {
  const [claiming, setClaiming] = useState(false);
  const [claimResult, setClaimResult] = useState<"idle" | "success" | "denied" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function claim() {
    setClaiming(true);
    setErrorMsg(null);
    try {
      // RPC is not in the generated types yet — cast through `any` for the
      // function name only. The call itself is fully server-validated.
      const { data, error } = await (supabase.rpc as any)("claim_first_admin");
      if (error) throw error;
      if (data === true) {
        setClaimResult("success");
        // Hard reload so the admin hook re-queries with the new role.
        setTimeout(() => window.location.reload(), 800);
      } else {
        setClaimResult("denied");
      }
    } catch (e: any) {
      setClaimResult("error");
      setErrorMsg(e?.message ?? "Could not claim command.");
    } finally {
      setClaiming(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center px-6 py-10">
      <div className="card-iron max-w-sm w-full text-center px-6 py-10">
        <div
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full"
          style={{ background: "oklch(0.30 0.15 25 / 0.18)" }}
        >
          <ShieldAlert size={26} style={{ color: "oklch(0.85 0.15 30)" }} />
        </div>
        <div className="text-stencil text-[10px] text-muted-foreground mb-2">Restricted</div>
        <h1 className="text-display text-2xl">Operator clearance required</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          This terminal is for command staff. If you should be here, your role hasn't been issued yet.
        </p>

        {claimResult === "success" && (
          <div className="mt-5 text-stencil text-[11px]" style={{ color: "var(--color-ember)" }}>
            Command granted. Reloading…
          </div>
        )}

        {claimResult !== "success" && (
          <button
            onClick={claim}
            disabled={claiming}
            className="mt-5 w-full inline-flex items-center justify-center gap-2 text-stencil text-[11px] px-5 py-3 rounded-xl border border-border hover:bg-card disabled:opacity-50"
          >
            {claiming ? (
              <>
                <Loader2 size={13} className="animate-spin" /> Verifying…
              </>
            ) : (
              <>
                <ShieldCheck size={13} /> Claim command (first operator only)
              </>
            )}
          </button>
        )}

        {claimResult === "denied" && (
          <p className="mt-3 text-mono text-[10px] text-muted-foreground">
            Command already assigned. Ask an existing admin to grant you access.
          </p>
        )}
        {claimResult === "error" && errorMsg && (
          <p className="mt-3 text-mono text-[10px]" style={{ color: "oklch(0.75 0.18 25)" }}>
            {errorMsg}
          </p>
        )}

        <Link
          to="/home"
          className="inline-block mt-4 text-stencil text-xs px-5 py-3 rounded-xl border border-border hover:bg-card"
        >
          Return to base
        </Link>
      </div>
    </div>
  );
}

// Re-export Navigate for callers that want to redirect manually.
export { Navigate };
