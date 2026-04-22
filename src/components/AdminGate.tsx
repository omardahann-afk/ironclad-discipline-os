import { Link, Navigate } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { AuthGate } from "./AuthGate";
import { useIsAdmin } from "../lib/admin";

/**
 * Wraps a route in two layers of protection:
 * 1. AuthGate — redirects unauthenticated users to /auth.
 * 2. Admin role check — server-validated via the `user_roles` table.
 *
 * Non-admin operators see a clear "restricted" screen instead of a redirect
 * loop, which makes it obvious the route exists but they lack access.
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
        <Link
          to="/home"
          className="inline-block mt-6 text-stencil text-xs px-5 py-3 rounded-xl border border-border hover:bg-card"
        >
          Return to base
        </Link>
      </div>
    </div>
  );
}

// Re-export Navigate for callers that want to redirect manually.
export { Navigate };
