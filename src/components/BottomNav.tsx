// 5-tab bottom navigation (IRONCLAD core loop):
// Home  ·  Train  ·  Fuel  ·  Progress  ·  Coach
// Train launches Live Coach immediately. Profile lives in the Home header.

import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Home as HomeIcon, LineChart, MessageSquare, Mic, UtensilsCrossed } from "lucide-react";
import { useApp } from "../lib/store";
import { buildDefaultSession, startLiveCoach } from "../lib/liveCoachLaunch";

type SideItem = {
  to: "/home" | "/food" | "/progress" | "/chat";
  label: string;
  icon: typeof HomeIcon;
  tutorial: string;
};

const left: SideItem[] = [
  { to: "/home", label: "Home", icon: HomeIcon, tutorial: "nav-home" },
  { to: "/food", label: "Fuel", icon: UtensilsCrossed, tutorial: "nav-fuel" },
];
const right: SideItem[] = [
  { to: "/progress", label: "Progress", icon: LineChart, tutorial: "nav-progress" },
  { to: "/chat", label: "Coach", icon: MessageSquare, tutorial: "nav-coach" },
];

export function BottomNav() {
  const loc = useLocation();
  const navigate = useNavigate();
  const { state } = useApp();

  const launchLive = () => {
    const plan = buildDefaultSession(state.training);
    startLiveCoach(plan, 0);
    navigate({ to: "/livecoach" });
  };

  const liveActive = loc.pathname === "/livecoach";

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-md px-4 pb-3">
        <div
          className="flex items-center justify-between rounded-2xl border border-border px-2 py-2 backdrop-blur-xl"
          style={{
            background: "oklch(0.16 0.006 270 / 0.85)",
            boxShadow:
              "0 20px 40px -20px oklch(0 0 0 / 0.8), 0 0 0 1px oklch(1 0 0 / 0.03) inset",
          }}
        >
          {left.map(({ to, label, icon: Icon, tutorial }) => {
            const active = loc.pathname === to || (to === "/home" && loc.pathname === "/");
            return (
              <NavItem
                key={to}
                to={to}
                label={label}
                Icon={Icon}
                active={active}
                tutorial={tutorial}
              />
            );
          })}

          {/* Center: Train → Live Coach quick-launch */}
          <button
            onClick={launchLive}
            aria-label="Start Live Training"
            data-tour="live"
            data-tutorial="nav-train"
            className="flex-1 flex flex-col items-center justify-center -mt-6 active:scale-90 transition-transform duration-75"
          >
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{
                background: liveActive
                  ? "linear-gradient(180deg, oklch(0.85 0.18 55), oklch(0.68 0.22 40))"
                  : "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
                boxShadow:
                  "0 10px 24px -6px oklch(0.62 0.22 40 / 0.7), 0 0 0 4px oklch(0.13 0.005 270)",
              }}
            >
              <Mic size={20} strokeWidth={2.5} />
            </div>
            <span
              className="text-[10px] text-stencil mt-1"
              style={{ color: liveActive ? "var(--color-ember)" : "var(--color-foreground)" }}
            >
              Train
            </span>
          </button>

          {right.map(({ to, label, icon: Icon, tutorial }) => {
            const active = loc.pathname === to;
            return (
              <NavItem
                key={to}
                to={to}
                label={label}
                Icon={Icon}
                active={active}
                tutorial={tutorial}
              />
            );
          })}
        </div>
      </div>
    </nav>
  );
}

function NavItem({
  to,
  label,
  Icon,
  active,
  tutorial,
}: {
  to: "/home" | "/food" | "/progress" | "/chat";
  label: string;
  Icon: React.ComponentType<{ size?: number; className?: string; style?: React.CSSProperties }>;
  active: boolean;
  tutorial?: string;
}) {
  return (
    <Link
      to={to}
      data-tutorial={tutorial}
      preload="intent"
      className="flex-1 flex flex-col items-center gap-1 py-2 rounded-xl transition-transform duration-75 active:scale-90"
      style={{
        background: active ? "oklch(0.24 0.01 270)" : "transparent",
      }}
    >
      <Icon
        size={20}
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
}
