import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Home, MessageSquare, Target, UtensilsCrossed, Mic } from "lucide-react";
import { useApp } from "../lib/store";
import { buildDefaultSession, startLiveCoach } from "../lib/liveCoachLaunch";

const items = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/nutrition", label: "Fuel", icon: UtensilsCrossed },
  { to: "/chat", label: "AI", icon: MessageSquare },
] as const;

export function BottomNav() {
  const loc = useLocation();
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-md px-4 pb-3">
        <div
          className="flex items-center justify-between rounded-2xl border border-border px-2 py-2 backdrop-blur-xl"
          style={{
            background: "oklch(0.16 0.006 270 / 0.85)",
            boxShadow: "0 20px 40px -20px oklch(0 0 0 / 0.8), 0 0 0 1px oklch(1 0 0 / 0.03) inset",
          }}
        >
          {items.map(({ to, label, icon: Icon }) => {
            const active = loc.pathname === to || (to === "/home" && loc.pathname === "/");
            return (
              <Link
                key={to}
                to={to}
                className="flex-1 flex flex-col items-center gap-1 py-2 rounded-xl transition-colors"
                style={{
                  background: active ? "oklch(0.24 0.01 270)" : "transparent",
                }}
              >
                <Icon
                  size={20}
                  className="transition-colors"
                  style={{ color: active ? "var(--color-ember)" : "var(--color-muted-foreground)" }}
                />
                <span
                  className="text-[10px] text-stencil"
                  style={{ color: active ? "var(--color-foreground)" : "var(--color-muted-foreground)" }}
                >
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
