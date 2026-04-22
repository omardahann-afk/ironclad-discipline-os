// 5-tab bottom navigation: Home / Train / Track / Progress / Profile.
// "Train" launches Live Coach immediately (most-used flow); Manual is reachable
// from Home + inside Live. "Track" opens a chooser grouping Food + Weights.
// All items expose stable `data-tutorial` selectors for the walkthrough.

import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Home, LineChart, ClipboardList, User, Mic } from "lucide-react";
import { useApp } from "../lib/store";
import { buildDefaultSession, startLiveCoach } from "../lib/liveCoachLaunch";

type LeftItem = {
  to: "/home" | "/track";
  label: string;
  icon: typeof Home;
  tutorial: string;
};
type RightItem = {
  to: "/progress" | "/settings";
  label: string;
  icon: typeof Home;
  tutorial: string;
};

const left: LeftItem[] = [
  { to: "/home", label: "Home", icon: Home, tutorial: "nav-home" },
  { to: "/track", label: "Track", icon: ClipboardList, tutorial: "nav-track" },
];
const right: RightItem[] = [
  { to: "/progress", label: "Progress", icon: LineChart, tutorial: "nav-progress" },
  { to: "/settings", label: "Profile", icon: User, tutorial: "nav-profile" },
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
            className="flex-1 flex flex-col items-center justify-center -mt-6"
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
  to: "/home" | "/track" | "/progress" | "/settings";
  label: string;
  Icon: React.ComponentType<{ size?: number; className?: string; style?: React.CSSProperties }>;
  active: boolean;
  tutorial?: string;
}) {
  return (
    <Link
      to={to}
      data-tutorial={tutorial}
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
}
