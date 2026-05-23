import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  LogOut,
  RefreshCw,
  User,
  ChevronRight,
  Calendar,
  Dumbbell,
  UtensilsCrossed,
  LineChart,
} from "lucide-react";
import { supabase } from "../integrations/supabase/client";
import { resetAllTutorials } from "../lib/tutorialState";
import { WatchSyncCard } from "../components/WatchSyncCard";
import { useMiniTour } from "../hooks/useTutorial";
import { MiniTour } from "../components/tutorial/MiniTour";
import { toast } from "sonner";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Account — IRONCLAD" },
      { name: "description", content: "Manage your account and tutorials." },
    ],
  }),
  component: Settings,
});

function Settings() {
  const nav = useNavigate();
  const [email, setEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const tour = useMiniTour("watchSync", { enabled: true, delayMs: 600 });

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      if (!data.user) {
        nav({ to: "/auth" });
        return;
      }
      setEmail(data.user.email ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [nav]);

  const signOut = async () => {
    setBusy(true);
    try {
      await supabase.auth.signOut();
      toast.success("Signed out");
      nav({ to: "/auth", replace: true });
    } catch {
      toast.error("Could not sign out");
    } finally {
      setBusy(false);
    }
  };

  const replayTutorials = () => {
    resetAllTutorials();
    toast.success("Tutorials reset. They'll appear again.");
  };

  return (
    <div className="px-5 pt-8 pb-24">
      <div className="flex items-center justify-between">
        <Link
          to="/home"
          className="w-10 h-10 rounded-xl flex items-center justify-center"
          style={{
            background: "oklch(0.18 0.008 270)",
            border: "1px solid oklch(0.30 0.01 270)",
          }}
        >
          <ArrowLeft size={16} />
        </Link>
      </div>

      <div className="mt-6">
        <div className="text-stencil text-[10px] tracking-[0.25em]" style={{ color: "var(--color-ember)" }}>
          ACCOUNT
        </div>
        <h1 className="text-display text-3xl mt-1.5 leading-tight">Settings</h1>
      </div>

      {/* User card */}
      <div
        className="mt-5 rounded-2xl p-4 flex items-center gap-3"
        style={{
          background: "oklch(0.18 0.04 50 / 0.4)",
          border: "1px solid oklch(0.32 0.04 50)",
        }}
      >
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center"
          style={{ background: "oklch(0.16 0.01 270)", color: "var(--color-ember)" }}
        >
          <User size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
            SIGNED IN
          </div>
          <div className="text-display text-base truncate">{email ?? "—"}</div>
        </div>
      </div>

      {/* Watch / Auto Sync */}
      <div className="mt-6">
        <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-2">
          DEVICES
        </div>
        <WatchSyncCard />
      </div>

      {/* Quick links */}
      <div className="mt-6 space-y-2">
        <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1">
          TRAINING
        </div>
        <Row to="/schedule" icon={Calendar} label="Training Schedule" />
        <Row to="/weights" icon={Dumbbell} label="Strength Progress" />
        <Row to="/food" icon={UtensilsCrossed} label="Food Diary" />
        <Row to="/progress" icon={LineChart} label="Progress / Analytics" />
      </div>

      <div className="mt-6 space-y-2">
        <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1">
          GUIDANCE
        </div>
        <button
          onClick={replayTutorials}
          className="w-full card-iron p-4 flex items-center gap-3 active:scale-[0.99]"
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: "oklch(0.16 0.01 270)", color: "var(--color-ember)" }}
          >
            <RefreshCw size={16} />
          </div>
          <div className="flex-1 text-left">
            <div className="text-display text-sm">Replay Tutorials</div>
            <div className="text-mono text-[11px] text-muted-foreground">
              Re-show walkthrough and feature intros.
            </div>
          </div>
        </button>
      </div>

      {/* Sign out */}
      <div className="mt-8">
        <button
          onClick={signOut}
          disabled={busy}
          className="w-full flex items-center justify-between rounded-xl px-5 py-4 active:scale-[0.99] transition disabled:opacity-50"
          style={{
            background: "oklch(0.20 0.10 25 / 0.25)",
            border: "1px solid oklch(0.55 0.20 25 / 0.45)",
            color: "oklch(0.92 0.10 30)",
          }}
        >
          <span className="text-stencil text-xs tracking-[0.2em]">
            {busy ? "SIGNING OUT…" : "SIGN OUT"}
          </span>
          <LogOut size={16} strokeWidth={2.5} />
        </button>
      </div>

      <p className="mt-8 text-center text-[11px] text-mono text-muted-foreground">
        IRONCLAD v1.0
      </p>

      {tour.show && <MiniTour tourKey="watchSync" onFinish={tour.dismiss} />}
    </div>
  );
}

function Row({
  to,
  icon: Icon,
  label,
}: {
  to: "/schedule" | "/weights" | "/food" | "/progress";
  icon: React.ComponentType<{ size?: number }>;
  label: string;
}) {
  return (
    <Link to={to} className="card-iron p-4 flex items-center gap-3 active:scale-[0.99] transition">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center"
        style={{ background: "oklch(0.16 0.01 270)", color: "var(--color-ember)" }}
      >
        <Icon size={16} />
      </div>
      <div className="flex-1 text-display text-sm">{label}</div>
      <ChevronRight size={16} className="text-muted-foreground" />
    </Link>
  );
}
