import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Calendar, Check, Plus } from "lucide-react";
import { toast } from "sonner";
import {
  listSchedule,
  next14Days,
  toggleScheduleComplete,
  upsertScheduleDay,
  type ScheduleDay,
} from "../lib/schedule";
import { supabase } from "../integrations/supabase/client";

export const Route = createFileRoute("/schedule")({
  head: () => ({
    meta: [
      { title: "Training Schedule — IRONCLAD" },
      { name: "description", content: "Plan your next two weeks." },
    ],
  }),
  component: SchedulePage,
});

function fmtDay(iso: string): { day: string; date: string; isToday: boolean } {
  const d = new Date(iso + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = d.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase();
  const date = d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return { day, date, isToday: d.getTime() === today.getTime() };
}

function SchedulePage() {
  const nav = useNavigate();
  const days = next14Days();
  const [byDate, setByDate] = useState<Record<string, ScheduleDay>>({});
  const [editingDate, setEditingDate] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        nav({ to: "/auth" });
        return;
      }
      try {
        const list = await listSchedule(days[0], days[days.length - 1]);
        if (cancelled) return;
        const map: Record<string, ScheduleDay> = {};
        for (const s of list) map[s.scheduled_date] = s;
        setByDate(map);
      } catch {
        toast.error("Failed to load schedule");
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav]);

  const startEdit = (date: string) => {
    setEditingDate(date);
    const cur = byDate[date];
    setTitle(cur?.workout_title ?? "");
    setNotes(cur?.workout_notes ?? "");
  };

  const save = async () => {
    if (!editingDate || !title.trim()) {
      toast.error("Add a workout name");
      return;
    }
    setBusy(true);
    try {
      const saved = await upsertScheduleDay({
        scheduled_date: editingDate,
        workout_title: title.trim(),
        workout_notes: notes.trim(),
      });
      setByDate((p) => ({ ...p, [editingDate]: saved }));
      setEditingDate(null);
      toast.success("Saved");
    } catch {
      toast.error("Could not save");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (s: ScheduleDay) => {
    const updated = { ...s, completed: !s.completed };
    setByDate((p) => ({ ...p, [s.scheduled_date]: updated }));
    try {
      await toggleScheduleComplete(s.id, updated.completed);
      if (updated.completed) toast.success("Workout complete");
    } catch {
      setByDate((p) => ({ ...p, [s.scheduled_date]: s }));
      toast.error("Could not update");
    }
  };

  const completedCount = Object.values(byDate).filter((s) => s.completed).length;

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
        <div className="text-stencil text-[10px] tracking-[0.25em] text-muted-foreground">
          NEXT 14 DAYS
        </div>
      </div>

      <div className="mt-6">
        <div className="text-stencil text-[10px] tracking-[0.25em]" style={{ color: "var(--color-ember)" }}>
          SCHEDULE
        </div>
        <h1 className="text-display text-3xl mt-1.5 leading-tight">Training Plan</h1>
        <p className="text-mono text-[12px] text-muted-foreground mt-2">
          Tap any day to assign a workout. Mark it done as you go.
        </p>
      </div>

      <div
        className="mt-5 rounded-2xl p-4 flex items-center justify-between"
        style={{
          background: "oklch(0.18 0.04 50 / 0.4)",
          border: "1px solid oklch(0.32 0.04 50)",
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: "oklch(0.16 0.01 270)", color: "var(--color-ember)" }}
          >
            <Calendar size={18} />
          </div>
          <div>
            <div className="text-stencil text-[10px] text-muted-foreground tracking-[0.2em]">
              PLANNED
            </div>
            <div className="text-display text-xl">{Object.keys(byDate).length}</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-stencil text-[10px] text-muted-foreground tracking-[0.2em]">
            DONE
          </div>
          <div className="text-display text-xl" style={{ color: "var(--color-ember)" }}>
            {completedCount}
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-2">
        {days.map((d) => {
          const s = byDate[d];
          const meta = fmtDay(d);
          return (
            <button
              key={d}
              onClick={() => startEdit(d)}
              className="w-full card-iron p-4 flex items-center gap-3 text-left active:scale-[0.99] transition"
              style={{
                borderColor: meta.isToday ? "var(--color-ember)" : undefined,
              }}
            >
              <div
                className="w-12 h-12 rounded-xl flex flex-col items-center justify-center shrink-0"
                style={{
                  background: meta.isToday ? "oklch(0.18 0.04 50)" : "oklch(0.16 0.01 270)",
                  color: meta.isToday ? "var(--color-ember)" : "var(--color-foreground)",
                }}
              >
                <div className="text-stencil text-[9px] tracking-[0.15em]">{meta.day}</div>
                <div className="text-display text-xs leading-none mt-0.5">
                  {meta.date.split(" ")[0]}
                </div>
              </div>
              <div className="flex-1 min-w-0">
                {s ? (
                  <>
                    <div className="text-display text-base truncate">{s.workout_title}</div>
                    {s.workout_notes && (
                      <div className="text-mono text-[11px] text-muted-foreground truncate">
                        {s.workout_notes}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-mono text-xs text-muted-foreground">
                    Tap to plan a workout
                  </div>
                )}
              </div>
              {s ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(s);
                  }}
                  aria-label="Toggle complete"
                  className="w-9 h-9 rounded-xl flex items-center justify-center"
                  style={{
                    background: s.completed
                      ? "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))"
                      : "oklch(0.18 0.008 270)",
                    color: s.completed ? "oklch(0.13 0.005 270)" : "var(--color-muted-foreground)",
                    border: s.completed ? "none" : "1px solid oklch(0.30 0.01 270)",
                  }}
                >
                  <Check size={14} strokeWidth={3} />
                </button>
              ) : (
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-muted-foreground"
                  style={{ background: "oklch(0.18 0.008 270)" }}
                >
                  <Plus size={14} />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Inline editor as modal */}
      {editingDate && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center px-4 pb-[env(safe-area-inset-bottom)]"
          style={{ background: "oklch(0 0 0 / 0.7)" }}
          onClick={() => setEditingDate(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl p-5 mb-0"
            onClick={(e) => e.stopPropagation()}
            style={{
              background:
                "linear-gradient(180deg, oklch(0.16 0.012 270) 0%, oklch(0.10 0.006 270) 100%)",
              border: "1px solid oklch(0.32 0.04 50)",
            }}
          >
            <div className="text-stencil text-[10px] tracking-[0.25em]" style={{ color: "var(--color-ember)" }}>
              {fmtDay(editingDate).day} · {fmtDay(editingDate).date}
            </div>
            <h2 className="text-display text-xl mt-1.5">Plan workout</h2>
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="Workout (e.g. Push Day)"
              className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base mt-4"
            />
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="Notes (optional)"
              className="w-full card-iron px-4 py-3 outline-none focus:ember-glow text-base mt-3 resize-none"
            />
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => setEditingDate(null)}
                className="flex-1 rounded-xl px-4 py-3 active:scale-[0.99]"
                style={{
                  background: "oklch(0.18 0.008 270)",
                  border: "1px solid oklch(0.30 0.01 270)",
                }}
              >
                <span className="text-stencil text-[10px] tracking-[0.2em] text-muted-foreground">
                  CANCEL
                </span>
              </button>
              <button
                onClick={save}
                disabled={busy}
                className="flex-[2] rounded-xl px-4 py-3 active:scale-[0.99] disabled:opacity-50"
                style={{
                  background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                  color: "oklch(0.13 0.005 270)",
                }}
              >
                <span className="text-stencil text-xs tracking-[0.2em]">
                  {busy ? "SAVING…" : "SAVE"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
