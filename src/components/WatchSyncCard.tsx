// Visible Watch / Auto Sync card.
//
// Used in Profile (primary entry point) and Progress (secondary).
// Honest UX: does not fabricate imported workouts. When connected,
// users can manually import a workout — that record flows into
// Progress (weekly summary, streak, calendar, recent activity).

import { useEffect, useState } from "react";
import { Watch, Plug, Unplug, RefreshCw, ChevronDown, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  PROVIDER_LABELS,
  connectWatch,
  disconnectWatch,
  formatLastSynced,
  getWatchSyncState,
  markSyncedNow,
  primeWatchSyncUid,
  type WatchProvider,
  type WatchSyncState,
} from "../lib/watchSync";
import { addSyncedActivity } from "../lib/syncedActivities";

const PROVIDER_OPTIONS: WatchProvider[] = [
  "apple-health",
  "google-fit",
  "garmin",
  "fitbit",
  "strava",
  "other",
];

const ACTIVITY_TYPES = [
  "workout",
  "run",
  "ride",
  "walk",
  "strength",
  "hiit",
  "yoga",
  "other",
];

export function WatchSyncCard({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<WatchSyncState>(() => getWatchSyncState());
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<WatchProvider>("apple-health");
  const [deviceLabel, setDeviceLabel] = useState("");
  const [busy, setBusy] = useState(false);

  // Import form state.
  const [importOpen, setImportOpen] = useState(false);
  const [activityType, setActivityType] = useState<string>("workout");
  const [whenLocal, setWhenLocal] = useState<string>(() => defaultLocalDateTime());
  const [duration, setDuration] = useState<string>("45");
  const [calories, setCalories] = useState<string>("");
  const [distance, setDistance] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  // Prime per-user namespace on mount, then hydrate.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await primeWatchSyncUid();
      if (!cancelled) setState(getWatchSyncState());
    })();
    const onChange = () => setState(getWatchSyncState());
    window.addEventListener("ironclad:watchsync-changed", onChange);
    return () => {
      cancelled = true;
      window.removeEventListener("ironclad:watchsync-changed", onChange);
    };
  }, []);

  const doConnect = () => {
    setBusy(true);
    try {
      const next = connectWatch(provider, deviceLabel.trim() || PROVIDER_LABELS[provider]);
      setState(next);
      setOpen(false);
      setDeviceLabel("");
      toast.success("Watch connected");
    } finally {
      setBusy(false);
    }
  };

  const doDisconnect = () => {
    setState(disconnectWatch());
    toast("Watch disconnected");
  };

  const doSync = () => {
    setBusy(true);
    try {
      const next = markSyncedNow();
      setState(next);
      setImportOpen(true);
      toast("Ready to import", {
        description: "Add a workout below to update Progress.",
      });
    } finally {
      setBusy(false);
    }
  };

  const doImport = async () => {
    const dur = Number(duration);
    if (!Number.isFinite(dur) || dur <= 0) {
      toast.error("Enter a valid duration");
      return;
    }
    const startedAt = localToISO(whenLocal);
    if (!startedAt) {
      toast.error("Enter a valid date/time");
      return;
    }
    setBusy(true);
    try {
      const cal = calories.trim() === "" ? null : Number(calories);
      const dist = distance.trim() === "" ? null : Number(distance);
      const created = await addSyncedActivity({
        provider: state.provider ?? "other",
        activity_type: activityType,
        started_at: startedAt,
        duration_minutes: dur,
        calories: cal !== null && Number.isFinite(cal) ? Math.round(cal) : null,
        distance_km: dist !== null && Number.isFinite(dist) ? dist : null,
        notes: notes.trim(),
      });
      if (!created) {
        toast.error("Could not save", { description: "Sign in and try again." });
        return;
      }
      // Stamp last sync time so the status line reflects the import.
      const next = markSyncedNow();
      setState(next);
      toast.success("Workout synced", { description: "Progress updated." });
      // Reset form
      setNotes("");
      setCalories("");
      setDistance("");
      setDuration("45");
      setWhenLocal(defaultLocalDateTime());
      setImportOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-tutorial="watch-sync-card"
      className="card-iron p-4"
      style={{
        background: "oklch(0.18 0.04 50 / 0.4)",
        border: "1px solid oklch(0.32 0.04 50)",
      }}
    >
      <div className="flex items-start gap-3">
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: "oklch(0.16 0.01 270)", color: "var(--color-ember)" }}
        >
          <Watch size={18} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
            AUTO SYNC
          </div>
          <div className="text-display text-base mt-0.5">
            {state.connected ? "Watch Connected" : "Connect Watch"}
          </div>
          <div
            data-tutorial="watch-sync-status"
            className="text-mono text-[11px] text-muted-foreground mt-1 truncate"
          >
            {state.connected
              ? `${PROVIDER_LABELS[state.provider ?? "other"]}${
                  state.deviceLabel ? ` · ${state.deviceLabel}` : ""
                } · ${formatLastSynced(state.lastSyncedAt)}`
              : "Not Connected · workouts will update Progress automatically once synced"}
          </div>
        </div>
      </div>

      {!compact && (
        <div className="mt-4 flex flex-wrap gap-2">
          {state.connected ? (
            <>
              <button
                onClick={doSync}
                disabled={busy}
                className="flex items-center gap-2 rounded-xl px-4 py-2.5 active:scale-[0.99] disabled:opacity-50"
                style={{
                  background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                  color: "oklch(0.13 0.005 270)",
                }}
              >
                <RefreshCw size={14} strokeWidth={2.75} />
                <span className="text-stencil text-[11px] tracking-[0.2em]">SYNC NOW</span>
              </button>
              <button
                onClick={() => setImportOpen((v) => !v)}
                className="flex items-center gap-2 rounded-xl px-4 py-2.5 active:scale-[0.99]"
                style={{
                  background: "oklch(0.18 0.008 270)",
                  border: "1px solid oklch(0.30 0.01 270)",
                }}
              >
                <Plus size={14} strokeWidth={2.5} />
                <span className="text-stencil text-[11px] tracking-[0.2em]">IMPORT WORKOUT</span>
              </button>
              <button
                onClick={doDisconnect}
                className="flex items-center gap-2 rounded-xl px-4 py-2.5 active:scale-[0.99]"
                style={{
                  background: "oklch(0.18 0.008 270)",
                  border: "1px solid oklch(0.30 0.01 270)",
                }}
              >
                <Unplug size={14} />
                <span className="text-stencil text-[11px] tracking-[0.2em]">DISCONNECT</span>
              </button>
            </>
          ) : (
            <button
              onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-2 rounded-xl px-4 py-2.5 active:scale-[0.99]"
              style={{
                background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
              }}
            >
              <Plug size={14} strokeWidth={2.75} />
              <span className="text-stencil text-[11px] tracking-[0.2em]">CONNECT WATCH</span>
              <ChevronDown
                size={14}
                style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform .2s" }}
              />
            </button>
          )}
        </div>
      )}

      {open && !state.connected && !compact && (
        <div className="mt-4 space-y-3">
          <div>
            <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1.5">
              PROVIDER
            </div>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as WatchProvider)}
              className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base"
            >
              {PROVIDER_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {PROVIDER_LABELS[p]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1.5">
              DEVICE NAME (OPTIONAL)
            </div>
            <input
              value={deviceLabel}
              onChange={(e) => setDeviceLabel(e.target.value)}
              maxLength={60}
              placeholder="e.g. Apple Watch Series 9"
              className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base"
            />
          </div>
          <button
            onClick={doConnect}
            disabled={busy}
            className="w-full flex items-center justify-between rounded-xl px-5 py-3 active:scale-[0.99] disabled:opacity-50"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <span className="text-stencil text-xs tracking-[0.2em]">
              {busy ? "CONNECTING…" : "CONFIRM CONNECTION"}
            </span>
            <Plug size={14} strokeWidth={2.75} />
          </button>
          <p className="text-mono text-[11px] text-muted-foreground leading-relaxed">
            Once connected, imported workouts update your Progress dashboard — weekly totals, streaks, calendar, and recent activity.
          </p>
        </div>
      )}

      {/* Import workout form */}
      {importOpen && state.connected && !compact && (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1.5">
                ACTIVITY
              </div>
              <select
                value={activityType}
                onChange={(e) => setActivityType(e.target.value)}
                className="w-full card-iron px-3 py-2.5 outline-none text-sm"
              >
                {ACTIVITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1.5">
                DURATION (MIN)
              </div>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full card-iron px-3 py-2.5 outline-none text-sm"
              />
            </div>
          </div>
          <div>
            <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1.5">
              WHEN
            </div>
            <input
              type="datetime-local"
              value={whenLocal}
              onChange={(e) => setWhenLocal(e.target.value)}
              className="w-full card-iron px-3 py-2.5 outline-none text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1.5">
                CALORIES (OPT.)
              </div>
              <input
                type="number"
                inputMode="numeric"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                className="w-full card-iron px-3 py-2.5 outline-none text-sm"
              />
            </div>
            <div>
              <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1.5">
                DISTANCE KM (OPT.)
              </div>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
                className="w-full card-iron px-3 py-2.5 outline-none text-sm"
              />
            </div>
          </div>
          <div>
            <div className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground mb-1.5">
              NOTES (OPT.)
            </div>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={200}
              placeholder="e.g. Easy zone-2 run"
              className="w-full card-iron px-3 py-2.5 outline-none text-sm"
            />
          </div>
          <button
            onClick={doImport}
            disabled={busy}
            className="w-full flex items-center justify-between rounded-xl px-5 py-3 active:scale-[0.99] disabled:opacity-50"
            style={{
              background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
              color: "oklch(0.13 0.005 270)",
            }}
          >
            <span className="text-stencil text-xs tracking-[0.2em]">
              {busy ? "SAVING…" : "ADD TO PROGRESS"}
            </span>
            <Plus size={14} strokeWidth={2.75} />
          </button>
          <p className="text-mono text-[11px] text-muted-foreground leading-relaxed">
            Saved workouts feed your weekly totals, streak, calendar, and recent activity automatically.
          </p>
        </div>
      )}
    </div>
  );
}

function defaultLocalDateTime(): string {
  const d = new Date();
  d.setSeconds(0, 0);
  // Format as YYYY-MM-DDTHH:MM in local time for <input type=datetime-local>.
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function localToISO(local: string): string | null {
  if (!local) return null;
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}
