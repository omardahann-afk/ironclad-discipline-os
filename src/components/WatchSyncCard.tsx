// Visible Watch / Auto Sync card.
//
// Used in Settings (primary entry point) and Progress (secondary).
// Honest UX: does not fabricate imported workouts. Provider hookup
// can be added without UI rewrite.

import { useEffect, useState } from "react";
import { Watch, Plug, Unplug, RefreshCw, ChevronDown } from "lucide-react";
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

const PROVIDER_OPTIONS: WatchProvider[] = [
  "apple-health",
  "google-fit",
  "garmin",
  "fitbit",
  "strava",
  "other",
];

export function WatchSyncCard({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<WatchSyncState>(() => getWatchSyncState());
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<WatchProvider>("apple-health");
  const [deviceLabel, setDeviceLabel] = useState("");
  const [busy, setBusy] = useState(false);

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
      toast.success("Sync attempted", {
        description: "Provider import will land in a future update.",
      });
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
              : "Not Connected · reduce manual workout logging"}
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
            Watch sync foundation is ready. Provider support can be expanded next — for now this records your device so the integration can attach to it.
          </p>
        </div>
      )}
    </div>
  );
}
