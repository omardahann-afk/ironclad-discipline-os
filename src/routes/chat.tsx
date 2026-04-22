import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useApp, computeScore, nextMove, type ChatMessage } from "../lib/store";
import { useState, useRef, useEffect, useMemo } from "react";
import { Send, ArrowLeft, AlertCircle, Zap, Sliders, RotateCw, HelpCircle } from "lucide-react";
import { toast } from "sonner";
import { resetAllTutorials, replayAutoWalkthrough } from "../lib/tutorialState";
import { useMiniTour } from "../hooks/useTutorial";
import { MiniTour } from "../components/tutorial/MiniTour";
import { Link } from "@tanstack/react-router";
import { BrandMark } from "../components/Brand";
import { CoachAvatar } from "../components/CoachAvatar";
import { AuthGate } from "../components/AuthGate";
import { supabase } from "../integrations/supabase/client";
import { WorkoutPlanCard } from "../components/WorkoutPlanCard";
import { TrainingPrefsSheet } from "../components/TrainingPrefsSheet";
import type { WorkoutPlan } from "../lib/workoutPlan";
import { listReports, formatRelativeDate, formatDuration } from "../lib/workoutReport";
import {
  inferConversationGoal,
  conversationGoalLabel,
  detectFriction,
  detectMood,
  detectDepth,
  isFollowUp,
  lastAssistantSnippet,
  type ConversationGoal,
} from "../lib/conversationMemory";
import { buildUiContext, summariseAction } from "../lib/uiContext";
import { getRecentActions } from "../lib/actionLog";
import { markTaskSurfaced, getTaskAgeMinutes, escalationLevel } from "../lib/escalation";

const PLAN_TAG = "<<IRONCLAD_PLAN>>";

// Pack/unpack plan into the persisted message content (DB column is plain text).
function packMessage(content: string, plan: unknown): string {
  if (!plan) return content;
  return `${content}\n${PLAN_TAG}${JSON.stringify(plan)}${PLAN_TAG}`;
}
function unpackMessage(raw: string): { content: string; plan: WorkoutPlan | null } {
  const idx = raw.indexOf(PLAN_TAG);
  if (idx === -1) return { content: raw, plan: null };
  const end = raw.indexOf(PLAN_TAG, idx + PLAN_TAG.length);
  if (end === -1) return { content: raw, plan: null };
  const json = raw.slice(idx + PLAN_TAG.length, end);
  try {
    const plan = JSON.parse(json) as WorkoutPlan;
    return { content: raw.slice(0, idx).trim(), plan };
  } catch {
    return { content: raw, plan: null };
  }
}

export const Route = createFileRoute("/chat")({
  head: () => ({
    meta: [
      { title: "AI Companion — IRONCLAD" },
      { name: "description", content: "Talk to your accountability companion." },
    ],
  }),
  component: () => (
    <AuthGate>
      <Chat />
    </AuthGate>
  ),
});

function Chat() {
  const { state, setState } = useApp();
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(false);
  const [warn, setWarn] = useState<string | null>(null);
  const [lastFailedMessage, setLastFailedMessage] = useState<string | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const tour = useMiniTour("chat", { enabled: true, delayMs: 600 });
  // Short-term conversational memory: the inferred goal persists between
  // turns so follow-up questions ("how?", "what do you mean?") stay aligned
  // to the same objective. It only updates when the topic clearly shifts.
  const conversationGoalRef = useRef<ConversationGoal>("general_help");

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [state.messages, typing]);

  const suggested = useMemo(() => nextMove(state.goals), [state.goals]);
  const score = computeScore(state.goals);


  if (!state.onboarded) return <Navigate to="/" />;

  const persistMessage = async (m: ChatMessage) => {
    const { data: sess } = await supabase.auth.getSession();
    const uid = sess.session?.user?.id;
    if (!uid) return;
    await supabase
      .from("ai_messages")
      .insert({ user_id: uid, role: m.role, content: packMessage(m.content, m.plan) });
  };

  const callChatApi = async (
    txt: string,
    history: Array<{ role: "user" | "assistant"; content: string }>,
    ctx: Record<string, unknown>,
    attempt: number
  ): Promise<Response> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          message: txt,
          tone: state.tone,
          context: ctx,
          history,
        }),
        signal: controller.signal,
      });
      return res;
    } catch (err) {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        return callChatApi(txt, history, ctx, attempt + 1);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }
  };

  const send = async (override?: string, isRetry = false) => {
    const txt = (override ?? draft).trim();
    if (!txt || typing) return;

    if (!isRetry) {
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: txt,
        timestamp: Date.now(),
      };
      setState((s) => ({ ...s, messages: [...s.messages, userMsg] }));
      persistMessage(userMsg);
      if (!override) setDraft("");
    }
    setTyping(true);
    setWarn(null);
    setLastFailedMessage(null);

    const activeGoals = state.goals.map((g) => g.title);
    const criticalGoals = state.goals.filter((g) => g.critical).map((g) => g.title);
    const completedToday = state.goals.filter((g) => g.completed).map((g) => g.title);
    const missedToday = state.goals.filter((g) => !g.completed).map((g) => g.title);
    const suggestedNextMove = suggested
      ? `${suggested.title} (${suggested.target}${suggested.critical ? " · CRITICAL" : ""} · ${suggested.weight}pts)`
      : null;

    const today = new Date().toISOString().slice(0, 10);
    const todayMeals = (state.meals ?? []).filter((m) => m.date === today);
    const nutritionTotals = todayMeals.reduce(
      (a, m) => ({
        calories: a.calories + m.calories,
        protein_g: a.protein_g + m.protein_g,
        carbs_g: a.carbs_g + m.carbs_g,
        fats_g: a.fats_g + m.fats_g,
      }),
      { calories: 0, protein_g: 0, carbs_g: 0, fats_g: 0 }
    );

    // Last completed live session — gives the AI real workout context to reference.
    const reports = listReports();
    const lastReport = reports[0]
      ? {
          mode: reports[0].mode,
          title: reports[0].title.slice(0, 60),
          when: formatRelativeDate(reports[0].endedAt),
          duration: formatDuration(reports[0].durationSec),
          exercises: reports[0].exercises.slice(0, 4).map((e) => e.name),
          topImprovement: reports[0].topImprovements[0]?.slice(0, 100) || "",
          nextFocus: reports[0].nextFocus.slice(0, 100),
          issueCount: reports[0].issues.length,
        }
      : null;

    // ----- Short-term conversational memory -----
    // Compute these BEFORE we build the request so they reflect the user's
    // latest turn (and the assistant's most recent answer).
    const priorMessages = state.messages; // before the new user message is appended
    const newGoal = inferConversationGoal(priorMessages, txt, conversationGoalRef.current);
    conversationGoalRef.current = newGoal;
    const friction = detectFriction(txt, priorMessages);
    const mood = detectMood(txt, {
      score,
      threshold: state.threshold,
      missedCriticals: state.goals.filter((g) => g.critical && !g.completed).length,
    });
    const depth = detectDepth(txt);
    const followUp = isFollowUp(txt);
    const previousAssistantSnippet = lastAssistantSnippet(priorMessages);

    // ----- UI awareness -----
    // Build a compact snapshot of the current screen + recent meaningful
    // actions so the AI can reference real visible buttons and acknowledge
    // steps the operator has already completed.
    const recentActionRows = getRecentActions(5);
    const ui = buildUiContext(
      typeof window !== "undefined" ? window.location.pathname : "/chat",
      recentActionRows
    );
    const lastAction = recentActionRows[0] ? summariseAction(recentActionRows[0]) : null;
    const recentActionsCompact = recentActionRows.slice(0, 5).map(summariseAction);

    // Decision Lock + Escalation tracking — measure how long the current
    // open task has been surfaced. Mark BEFORE reading age so the first turn
    // shows level 1 (0 min).
    const nextMoveId = suggested?.id ?? null;
    markTaskSurfaced(nextMoveId);
    const nextMoveAgeMinutes = getTaskAgeMinutes(nextMoveId);
    const escLevel = escalationLevel(nextMoveAgeMinutes);

    const ctx = {
      name: state.name,
      mission: state.mission,
      threshold: state.threshold,
      currentStreak: state.currentStreak,
      bestStreak: state.bestStreak,
      score,
      activeGoals,
      criticalGoals,
      completedToday,
      missedToday,
      suggestedNextMove,
      training: state.training,
      nutrition: {
        ...nutritionTotals,
        meals: todayMeals.length,
        recent: todayMeals.slice(0, 5).map((m) => m.name),
      },
      activeScreen: ui.screenName,
      lastReport,
      // Memory signals — keep replies on-topic across multiple turns.
      conversationGoal: conversationGoalLabel[newGoal],
      friction,
      mood,
      depth,
      isFollowUp: followUp,
      previousAssistantSnippet,
      // Screen-action awareness — what the operator can see and what
      // just happened in the app.
      uiContext: ui,
      lastAction,
      recentActions: recentActionsCompact,
      // Decision Lock + Escalation Engine signals.
      nextMoveId,
      nextMoveAgeMinutes,
      escalationLevel: escLevel,
    };

    // 14 turns of recent history give the model genuine continuity without
    // blowing up token cost. Server caps at 20 via Zod for safety.
    const baseMsgs = isRetry ? state.messages : [...state.messages, { role: "user", content: txt } as ChatMessage];
    const history = baseMsgs.slice(-14).map((m) => ({
      role: (m.role === "ai" ? "assistant" : "user") as "assistant" | "user",
      content: m.content,
    }));

    let replyText = "";
    let plan: WorkoutPlan | null = null;
    let warnMsg: string | null = null;
    let failed = false;
    try {
      const res = await callChatApi(txt, history.slice(0, -1), ctx, 0);
      const data = await res.json().catch(() => null);
      if (data?.reply) {
        replyText = data.reply as string;
        plan = (data.plan as WorkoutPlan) || null;
        if (data.rateLimited) warnMsg = "Rate limited — wait a moment, then retry.";
        else if (data.paymentRequired) warnMsg = "AI credits exhausted — top up workspace usage.";
        else if (data.fallback) warnMsg = "Working offline — limited reply.";
      } else {
        replyText = "Signal dropped. Stay locked in — tap retry when ready.";
        warnMsg = "Network hiccup. Tap retry.";
        failed = true;
      }
    } catch (err) {
      console.error("[chat] request failed", err);
      replyText = "Signal dropped. Stay locked in — tap retry when ready.";
      warnMsg = "Network hiccup. Tap retry.";
      failed = true;
    }

    setWarn(warnMsg);
    if (failed) {
      setLastFailedMessage(txt);
      setTyping(false);
      return;
    }

    const aiMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "ai",
      content: replyText,
      timestamp: Date.now(),
      plan: plan ?? undefined,
    };
    setState((s) => ({ ...s, messages: [...s.messages, aiMsg] }));
    persistMessage(aiMsg);
    setTyping(false);
  };

  const fmt = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="flex flex-col h-dvh">
      {/* header */}
      <div
        className="sticky top-0 z-30 px-4 py-3 flex items-center gap-3 backdrop-blur-xl border-b"
        style={{ background: "oklch(0.13 0.005 270 / 0.85)", borderColor: "var(--color-border)" }}
      >
        <Link to="/home" className="p-1 -ml-1">
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1 flex items-center gap-2.5">
          <CoachAvatar size={36} />
          <div>
            <div className="text-display text-sm leading-tight">IRONCLAD</div>
            <div className="text-mono text-[10px] text-muted-foreground capitalize">
              {state.tone} · online
            </div>
          </div>
        </div>
        <button
          onClick={() => {
            resetAllTutorials();
            replayAutoWalkthrough();
            toast.success("Tutorials reset", {
              description: "Walkthrough will replay next time you open Home.",
              duration: 2400,
            });
          }}
          aria-label="Replay tutorials"
          className="p-1.5 rounded-md transition active:scale-95"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.28 0.01 270)" }}
        >
          <HelpCircle size={15} style={{ color: "var(--color-iron)" }} />
        </button>
        <button
          onClick={() => setPrefsOpen(true)}
          aria-label="Training preferences"
          className="p-1.5 rounded-md transition active:scale-95"
          style={{ background: "oklch(0.18 0.008 270)", border: "1px solid oklch(0.28 0.01 270)" }}
        >
          <Sliders size={15} style={{ color: "var(--color-iron)" }} />
        </button>
        <BrandMark size={20} />
      </div>

      {/* pinned next move — live, always visible */}
      {suggested ? (
        <div
          className="sticky top-[60px] z-20 px-4 py-2.5 backdrop-blur-xl border-b flex items-center gap-3"
          style={{
            background: suggested.critical
              ? "linear-gradient(90deg, oklch(0.20 0.05 30 / 0.85), oklch(0.13 0.005 270 / 0.85))"
              : "oklch(0.15 0.008 270 / 0.9)",
            borderColor: suggested.critical ? "oklch(0.55 0.18 30 / 0.4)" : "var(--color-border)",
          }}
        >
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
            style={{
              background: suggested.critical ? "oklch(0.62 0.22 25 / 0.18)" : "oklch(0.72 0.20 55 / 0.18)",
              color: suggested.critical ? "oklch(0.78 0.20 30)" : "var(--color-ember)",
            }}
          >
            <Zap size={15} strokeWidth={2.5} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-stencil text-[9px]" style={{ color: "var(--color-ember)" }}>
              Next Move {suggested.critical && "· Critical"}
            </div>
            <div className="text-display text-sm leading-tight truncate">
              {suggested.title}{" "}
              <span className="text-muted-foreground font-normal">— {suggested.target}</span>
            </div>
          </div>
          <div
            className="text-stencil text-[9px] px-1.5 py-0.5 rounded shrink-0"
            style={{ background: "oklch(0.22 0.008 270)", color: "var(--color-iron)" }}
          >
            +{suggested.weight}
          </div>
        </div>
      ) : (
        <div
          className="sticky top-[60px] z-20 px-4 py-2 backdrop-blur-xl border-b text-stencil text-[10px]"
          style={{
            background: "oklch(0.13 0.005 270 / 0.9)",
            borderColor: "var(--color-border)",
            color: "var(--color-success)",
          }}
        >
          All goals closed · Maintain the standard
        </div>
      )}

      {/* messages */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-4 py-6 space-y-4"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 220px)" }}
      >
        {state.messages.map((m) => {
          // For persisted messages, the plan may be embedded in content.
          const { content: cleanContent, plan: parsedPlan } = unpackMessage(m.content);
          const plan = (m.plan as WorkoutPlan | undefined) ?? parsedPlan ?? null;
          const text = (m.plan ? m.content : cleanContent).trim();
          return (
            <div
              key={m.id}
              className={`flex items-end gap-2 ${m.role === "user" ? "justify-end" : "justify-start"} slide-up`}
            >
              {m.role === "ai" && <CoachAvatar size={28} />}
              <div className={`${plan ? "max-w-[88%]" : "max-w-[78%]"} space-y-2`}>
                {text && (
                  <div
                    className="px-4 py-3 rounded-2xl text-[15px] leading-relaxed"
                    style={
                      m.role === "user"
                        ? {
                            background: "oklch(0.30 0.012 270)",
                            borderTopRightRadius: 6,
                          }
                        : {
                            background:
                              "linear-gradient(180deg, oklch(0.21 0.008 270), oklch(0.17 0.006 270))",
                            border: "1px solid oklch(0.30 0.01 270)",
                            borderTopLeftRadius: 6,
                          }
                    }
                  >
                    {text}
                  </div>
                )}
                {plan && <WorkoutPlanCard plan={plan} />}
                <div
                  className={`text-mono text-[10px] text-muted-foreground ${m.role === "user" ? "text-right" : "text-left"}`}
                >
                  {fmt(m.timestamp)}
                </div>
              </div>
            </div>
          );
        })}
        {typing && (
          <div className="flex items-end gap-2 justify-start">
            <CoachAvatar size={28} />
            <div
              className="px-4 py-3 rounded-2xl flex gap-1"
              style={{
                background: "linear-gradient(180deg, oklch(0.21 0.008 270), oklch(0.17 0.006 270))",
                border: "1px solid oklch(0.30 0.01 270)",
                borderTopLeftRadius: 6,
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full pulse-dot"
                style={{ background: "var(--color-ember)" }}
              />
              <span
                className="w-1.5 h-1.5 rounded-full pulse-dot"
                style={{ background: "var(--color-ember)", animationDelay: "0.15s" }}
              />
              <span
                className="w-1.5 h-1.5 rounded-full pulse-dot"
                style={{ background: "var(--color-ember)", animationDelay: "0.3s" }}
              />
            </div>
          </div>
        )}
      </div>

      {/* input dock */}
      <div
        className="fixed inset-x-0 z-30 px-4 pt-3 pb-3 backdrop-blur-xl border-t"
        style={{
          bottom: "calc(env(safe-area-inset-bottom) + 84px)",
          background: "oklch(0.13 0.005 270 / 0.92)",
          borderColor: "var(--color-border)",
        }}
      >
        <div className="mx-auto max-w-md space-y-2">
          {warn && (
            <div
              className="flex items-center gap-2 text-[11px] text-mono px-3 py-1.5 rounded-lg"
              style={{
                background: "oklch(0.30 0.15 25 / 0.18)",
                color: "oklch(0.85 0.15 30)",
                border: "1px solid oklch(0.55 0.20 25 / 0.4)",
              }}
            >
              <AlertCircle size={12} />
              <span className="flex-1">{warn}</span>
              {lastFailedMessage && !typing && (
                <button
                  onClick={() => send(lastFailedMessage, true)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded transition active:scale-95"
                  style={{
                    background: "oklch(0.55 0.20 25 / 0.35)",
                    color: "oklch(0.95 0.05 80)",
                    border: "1px solid oklch(0.65 0.20 25 / 0.6)",
                  }}
                >
                  <RotateCw size={11} /> Retry
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              maxLength={500}
              disabled={typing}
              placeholder={typing ? "IRONCLAD is responding…" : "Report in. No excuses."}
              data-tutorial="chat-input"
              className="flex-1 card-iron px-4 py-3 outline-none focus:ember-glow text-[15px] disabled:opacity-60"
            />
            <button
              onClick={() => send()}
              disabled={!draft.trim() || typing}
              aria-label="Send message"
              className="w-12 h-12 rounded-xl flex items-center justify-center disabled:opacity-40 transition active:scale-95"
              style={{
                background: "linear-gradient(180deg, oklch(0.78 0.18 55), oklch(0.62 0.22 40))",
                color: "oklch(0.13 0.005 270)",
              }}
            >
              <Send size={18} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      </div>

      <TrainingPrefsSheet open={prefsOpen} onOpenChange={setPrefsOpen} />
      {tour.show && <MiniTour tourKey="chat" onFinish={tour.dismiss} />}
    </div>
  );
}
