import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Users,
  UserPlus,
  TrendingUp,
  Activity,
  Crown,
  ArrowLeft,
  Eye,
  Target as TargetIcon,
  Flame,
  Repeat,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { supabase } from "../integrations/supabase/client";
import { AdminGate } from "../components/AdminGate";
import { BrandMark } from "../components/Brand";

export const Route = createFileRoute("/admin/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — IRONCLAD Command" },
      { name: "description", content: "Operator base — registration analytics." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => (
    <AdminGate>
      <Analytics />
    </AdminGate>
  ),
});

interface ProfileRow {
  user_id: string;
  created_at: string;
  plan_status: string;
}
interface CheckinRow {
  user_id: string;
  date: string;
}
interface PageViewRow {
  session_token: string;
  created_at: string;
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function daysAgo(n: number): Date {
  return startOfDay(new Date(Date.now() - n * 86_400_000));
}
function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function Analytics() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [checkins, setCheckins] = useState<CheckinRow[]>([]);
  const [pageViews, setPageViews] = useState<PageViewRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const since30 = daysAgo(30).toISOString();

      const [pRes, cRes, vRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("user_id, created_at, plan_status")
          .order("created_at", { ascending: false })
          .limit(2000),
        // Pull all-time check-ins (user + date only) so we can compute
        // activation and retention without extra round-trips. Bounded for safety.
        supabase
          .from("daily_checkins")
          .select("user_id, date")
          .order("date", { ascending: false })
          .limit(20_000),
        supabase
          .from("page_views")
          .select("session_token, created_at")
          .gte("created_at", since30)
          .limit(10_000),
      ]);

      if (cancelled) return;
      if (pRes.error) setError(pRes.error.message);
      setProfiles((pRes.data as ProfileRow[]) ?? []);
      setCheckins((cRes.data as CheckinRow[]) ?? []);
      setPageViews((vRes.data as PageViewRow[]) ?? []);
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const metrics = useMemo(() => {
    const now = Date.now();
    const cutoff7 = now - 7 * 86_400_000;
    const cutoff30 = now - 30 * 86_400_000;
    const today = isoDay(new Date());
    const sevenDaysAgoISO = isoDay(daysAgo(7));

    const totalUsers = profiles.length;
    const newLast7 = profiles.filter((p) => new Date(p.created_at).getTime() >= cutoff7).length;
    const newLast30 = profiles.filter((p) => new Date(p.created_at).getTime() >= cutoff30).length;

    const proUsers = profiles.filter((p) => p.plan_status === "pro").length;
    const freeUsers = totalUsers - proUsers;

    // Build a per-user check-in date map ONCE — reused for active, activation,
    // and retention. Using Set for O(1) lookups and unique day counts.
    const userCheckinDays = new Map<string, Set<string>>();
    for (const c of checkins) {
      const set = userCheckinDays.get(c.user_id) ?? new Set<string>();
      set.add(c.date);
      userCheckinDays.set(c.user_id, set);
    }

    // Active = has any daily check-in in the last 7 days.
    let active7 = 0;
    for (const [, days] of userCheckinDays) {
      for (const d of days) {
        if (d >= sevenDaysAgoISO) {
          active7++;
          break;
        }
      }
    }

    // Activation: % of registered users who have completed at least 1 check-in
    // ever. The honest "did this product actually start working for them?" rate.
    const activatedUsers = userCheckinDays.size;
    const activationRate = totalUsers > 0 ? (activatedUsers / totalUsers) * 100 : 0;

    // Retention: of activated users, % who have at least 2 distinct check-in
    // days (i.e. they came back at least once after their first session).
    let returnedUsers = 0;
    for (const [, days] of userCheckinDays) {
      if (days.size >= 2) returnedUsers++;
    }
    const retentionRate = activatedUsers > 0 ? (returnedUsers / activatedUsers) * 100 : 0;

    // Distinct visitor sessions in last 30 days (proxy for visitors).
    const visitorTokens = new Set(pageViews.map((v) => v.session_token));
    const visitors30 = visitorTokens.size;

    // Conversion: signups in last 30d / unique visitors in last 30d.
    // Capped at 100% — visitor count can undercount if cookies are blocked.
    const conversion =
      visitors30 > 0 ? Math.min(100, (newLast30 / visitors30) * 100) : null;

    // Daily signup trend (last 30 days, gap-filled).
    const signupsByDay = new Map<string, number>();
    for (let i = 29; i >= 0; i--) signupsByDay.set(isoDay(daysAgo(i)), 0);
    for (const p of profiles) {
      const day = p.created_at.slice(0, 10);
      if (signupsByDay.has(day)) {
        signupsByDay.set(day, (signupsByDay.get(day) ?? 0) + 1);
      }
    }
    const trend = Array.from(signupsByDay.entries()).map(([date, count]) => ({
      date,
      count,
      label: date.slice(5), // MM-DD
    }));

    // Today's signups vs yesterday's — for the small trend pill.
    const todayCount = signupsByDay.get(today) ?? 0;
    const yesterdayCount = signupsByDay.get(isoDay(daysAgo(1))) ?? 0;
    const dayDelta = todayCount - yesterdayCount;

    return {
      totalUsers,
      newLast7,
      newLast30,
      proUsers,
      freeUsers,
      active7,
      visitors30,
      conversion,
      trend,
      activatedUsers,
      activationRate,
      returnedUsers,
      retentionRate,
      dayDelta,
    };
  }, [profiles, checkins, pageViews]);

  const proPct = metrics.totalUsers > 0 ? (metrics.proUsers / metrics.totalUsers) * 100 : 0;
  const activePct = metrics.totalUsers > 0 ? (metrics.active7 / metrics.totalUsers) * 100 : 0;

  return (
    <div className="min-h-dvh px-5 py-6 pb-12">
      <header className="flex items-center justify-between mb-6">
        <Link
          to="/home"
          className="flex items-center gap-1.5 text-stencil text-[11px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft size={14} /> Base
        </Link>
        <BrandMark />
      </header>

      <div className="mb-6">
        <div
          className="text-stencil text-[10px] mb-2"
          style={{ color: "var(--color-ember)" }}
        >
          Command · Analytics
        </div>
        <h1 className="text-display text-3xl leading-tight">Registered operators</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Live counts from the database. No third-party trackers.
        </p>
      </div>

      {loading && (
        <div className="card-iron px-5 py-6 text-stencil text-[11px] text-muted-foreground">
          Loading metrics…
        </div>
      )}

      {error && (
        <div
          className="px-4 py-3 rounded-xl text-mono text-[11px] mb-4"
          style={{
            background: "oklch(0.30 0.15 25 / 0.18)",
            color: "oklch(0.85 0.15 30)",
            border: "1px solid oklch(0.55 0.20 25 / 0.4)",
          }}
        >
          {error}
        </div>
      )}

      {!loading && (
        <>
          {/* Hero metric */}
          <section
            className="card-iron px-5 py-6 mb-4"
            style={{
              background:
                "linear-gradient(180deg, oklch(0.20 0.02 55 / 0.6), oklch(0.16 0.006 270 / 0.85))",
            }}
          >
            <div className="flex items-center gap-2 text-stencil text-[10px] text-muted-foreground mb-2">
              <Users size={12} /> Total registered
            </div>
            <div className="text-display text-6xl leading-none tracking-tight">
              {metrics.totalUsers.toLocaleString()}
            </div>
            <div className="mt-3 flex items-center gap-3 text-mono text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <UserPlus size={12} style={{ color: "var(--color-ember)" }} />
                +{metrics.newLast7} last 7d
              </span>
              <span>·</span>
              <span>+{metrics.newLast30} last 30d</span>
            </div>
          </section>

          {/* KPI grid */}
          <div className="grid grid-cols-2 gap-3 mb-4">
            <KpiCard
              icon={Activity}
              label="Active 7d"
              value={metrics.active7.toLocaleString()}
              sub={`${activePct.toFixed(0)}% of total`}
            />
            <KpiCard
              icon={Eye}
              label="Visitors 30d"
              value={metrics.visitors30.toLocaleString()}
              sub="Unique sessions"
            />
            <KpiCard
              icon={TargetIcon}
              label="Conversion"
              value={
                metrics.conversion === null
                  ? "—"
                  : `${metrics.conversion.toFixed(1)}%`
              }
              sub="Visitor → signup, 30d"
            />
            <KpiCard
              icon={Crown}
              label="Pro plan"
              value={metrics.proUsers.toLocaleString()}
              sub={`${proPct.toFixed(0)}% paid`}
            />
          </div>

          {/* Activation + Retention */}
          <section className="card-iron px-5 py-5 mb-4">
            <div className="flex items-center gap-2 text-stencil text-[10px] text-muted-foreground mb-4">
              <Flame size={12} /> Product engagement
            </div>
            <div className="grid grid-cols-2 gap-5">
              <EngagementMetric
                icon={Flame}
                label="Activation"
                value={`${metrics.activationRate.toFixed(0)}%`}
                detail={`${metrics.activatedUsers} of ${metrics.totalUsers} ran a check-in`}
                pct={metrics.activationRate}
                accent="oklch(0.72 0.20 55)"
              />
              <EngagementMetric
                icon={Repeat}
                label="Retention"
                value={`${metrics.retentionRate.toFixed(0)}%`}
                detail={`${metrics.returnedUsers} returned for day 2+`}
                pct={metrics.retentionRate}
                accent="oklch(0.70 0.16 200)"
              />
            </div>
          </section>
          <section className="card-iron px-4 py-5 mb-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2 text-stencil text-[10px] text-muted-foreground">
                <TrendingUp size={12} /> Signups · last 30 days
              </div>
              <div className="text-mono text-[11px]" style={{ color: "var(--color-ember)" }}>
                {metrics.newLast30} total
              </div>
            </div>
            <div className="h-44 -mx-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={metrics.trend} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="oklch(0.30 0.01 270 / 0.4)" strokeDasharray="2 4" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke="oklch(0.55 0.01 270)"
                    fontSize={9}
                    interval="preserveStartEnd"
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="oklch(0.55 0.01 270)"
                    fontSize={9}
                    allowDecimals={false}
                    tickLine={false}
                    axisLine={false}
                    width={28}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "oklch(0.16 0.006 270)",
                      border: "1px solid oklch(0.30 0.01 270)",
                      borderRadius: 10,
                      fontSize: 11,
                      color: "oklch(0.95 0.01 270)",
                    }}
                    cursor={{ stroke: "oklch(0.62 0.22 40 / 0.4)", strokeWidth: 1 }}
                    labelStyle={{ color: "oklch(0.62 0.22 40)" }}
                  />
                  <Line
                    type="monotone"
                    dataKey="count"
                    stroke="oklch(0.72 0.20 55)"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, fill: "oklch(0.72 0.20 55)" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Plan breakdown */}
          <section className="card-iron px-5 py-5 mb-4">
            <div className="flex items-center gap-2 text-stencil text-[10px] text-muted-foreground mb-3">
              <Crown size={12} /> Plan breakdown
            </div>
            <PlanBar free={metrics.freeUsers} pro={metrics.proUsers} />
            <div className="mt-3 flex items-center justify-between text-mono text-[11px]">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ background: "oklch(0.55 0.01 270)" }} />
                <span className="text-muted-foreground">Free</span>
                <span className="text-foreground">{metrics.freeUsers}</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: "oklch(0.72 0.20 55)" }}
                />
                <span className="text-muted-foreground">Pro</span>
                <span className="text-foreground">{metrics.proUsers}</span>
              </div>
            </div>
          </section>

          {/* Footer note */}
          <p className="text-center text-mono text-[10px] text-muted-foreground mt-2">
            Source: profiles · daily_checkins · page_views · live database
          </p>
        </>
      )}
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ size?: number; style?: React.CSSProperties }>;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="card-iron px-4 py-4">
      <div className="flex items-center gap-1.5 text-stencil text-[10px] text-muted-foreground mb-2">
        <Icon size={11} />
        {label}
      </div>
      <div className="text-display text-2xl leading-none">{value}</div>
      <div className="mt-1.5 text-mono text-[10px] text-muted-foreground">{sub}</div>
    </div>
  );
}

function PlanBar({ free, pro }: { free: number; pro: number }) {
  const total = free + pro;
  const proPct = total > 0 ? (pro / total) * 100 : 0;
  const freePct = 100 - proPct;
  return (
    <div className="h-3 rounded-full overflow-hidden flex" style={{ background: "oklch(0.22 0.01 270)" }}>
      <div
        className="h-full transition-all"
        style={{
          width: `${freePct}%`,
          background: "oklch(0.55 0.01 270)",
        }}
      />
      <div
        className="h-full transition-all"
        style={{
          width: `${proPct}%`,
          background: "linear-gradient(90deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
        }}
      />
    </div>
  );
}

function EngagementMetric({
  icon: Icon,
  label,
  value,
  detail,
  pct,
  accent,
}: {
  icon: React.ComponentType<{ size?: number; style?: React.CSSProperties }>;
  label: string;
  value: string;
  detail: string;
  pct: number;
  accent: string;
}) {
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div>
      <div className="flex items-center gap-1.5 text-stencil text-[10px] text-muted-foreground mb-2">
        <Icon size={11} style={{ color: accent }} />
        {label}
      </div>
      <div className="text-display text-3xl leading-none" style={{ color: accent }}>
        {value}
      </div>
      <div
        className="mt-3 h-1.5 rounded-full overflow-hidden"
        style={{ background: "oklch(0.22 0.01 270)" }}
      >
        <div
          className="h-full transition-all"
          style={{ width: `${clamped}%`, background: accent }}
        />
      </div>
      <div className="mt-2 text-mono text-[10px] text-muted-foreground">{detail}</div>
    </div>
  );
}
