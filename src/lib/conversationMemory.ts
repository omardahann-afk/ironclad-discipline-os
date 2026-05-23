/**
 * Short-term conversational memory utilities for the IRONCLAD chat.
 *
 * These run on the client before each AI request. They extract three
 * lightweight signals that the server prompt uses to keep replies on-topic
 * across multiple turns:
 *
 * 1. conversationGoal — what the user is currently trying to accomplish
 *    (e.g. "learn manual mode", "fix diet today"). Inferred from the most
 *    recent user turns. Stable across follow-ups; updates only when the
 *    topic clearly shifts.
 * 2. friction — emotional/cognitive state of the operator right now
 *    (confused, frustrated, low_energy, repeating, none). Drives reply
 *    style server-side.
 * 3. follow-up detection — whether the latest message is a clarification
 *    on the previous answer ("what do you mean?", "how?", "show me").
 *    When true the server is told to continue the prior thread instead of
 *    restarting from scratch.
 */

import type { ChatMessage } from "./store";

export type ConversationGoal =
  | "learn_manual_mode"
  | "learn_auto_mode"
  | "understand_score"
  | "understand_streak"
  | "get_through_workout"
  | "fix_diet"
  | "regain_motivation"
  | "review_last_report"
  | "build_workout_plan"
  | "general_help";

export const conversationGoalLabel: Record<ConversationGoal, string> = {
  learn_manual_mode: "learn manual live mode",
  learn_auto_mode: "learn auto live mode",
  understand_score: "understand discipline score",
  understand_streak: "understand streak / threshold",
  get_through_workout: "get through current workout",
  fix_diet: "fix diet / nutrition today",
  regain_motivation: "regain motivation",
  review_last_report: "review last live session report",
  build_workout_plan: "build a workout plan",
  general_help: "general help",
};

export type Friction = "confused" | "frustrated" | "low_energy" | "repeating" | "none";

/**
 * Operator mood — broader than friction. Drives WHICH response playbook the
 * AI follows (stress, procrastination, high-performance, etc.). Friction
 * still controls reply *style* (tone, brevity); mood controls *substance*.
 *
 * Order of precedence is enforced in detectMood():
 *   stressed > overwhelmed > procrastinating > low_energy > confused >
 *   high_performance > neutral
 */
export type OperatorMood =
  | "stressed"        // anxiety / pressure / can't think straight
  | "overwhelmed"     // too much, split attention, freezing
  | "procrastinating" // delaying, "later", avoiding the task
  | "low_energy"      // tired, drained, no fuel
  | "confused"        // doesn't understand the system / what to do
  | "high_performance"// crushing it — push for the finish
  | "neutral";

export const operatorMoodLabel: Record<OperatorMood, string> = {
  stressed: "stressed / under pressure",
  overwhelmed: "overwhelmed / split focus",
  procrastinating: "procrastinating / delaying",
  low_energy: "low energy / drained",
  confused: "confused / unclear",
  high_performance: "high performance / momentum",
  neutral: "neutral",
};

/**
 * Infer the operator's mood from the latest message + live system state.
 * `score` and `threshold` come from the dossier; if the operator is well
 * above threshold AND uses positive/momentum language we tag high_performance.
 */
export function detectMood(
  latest: string,
  ctx: { score: number; threshold: number; missedCriticals: number }
): OperatorMood {
  const m = latest.trim().toLowerCase();

  // STRESSED — explicit anxiety / pressure language.
  if (
    /\b(stress(ed)?|anxious|anxiety|panic|overthink|spiral|spiraling|losing it|too much pressure|breaking down|on edge|wired|can'?t breathe|heart racing)\b/.test(
      m
    )
  ) {
    return "stressed";
  }

  // OVERWHELMED — too much, split, frozen.
  if (
    /\b(overwhelm|too much|so much|don'?t know where to start|where do i (even )?(start|begin)|frozen|paralyz|can'?t think|head'?s spinning|all at once|drowning|buried)\b/.test(
      m
    )
  ) {
    return "overwhelmed";
  }

  // PROCRASTINATING — delaying, later, avoiding.
  if (
    /\b(later|tomorrow|in a bit|in a minute|after (this|lunch|dinner)|don'?t feel like|not in the mood|avoid|put(ting)? off|delay|skip(ping)? (today|it)|been meaning to|haven'?t (started|done))\b/.test(
      m
    )
  ) {
    return "procrastinating";
  }

  // LOW ENERGY — tired, drained.
  if (
    /\b(tired|exhausted|drained|no energy|wiped|fried|dead|burnt? ?out|low energy|can'?t move|sluggish|heavy)\b/.test(
      m
    )
  ) {
    return "low_energy";
  }

  // CONFUSED — same patterns as friction.confused but broader.
  if (
    /\b(don'?t (get|understand)|confused|not sure|unclear|lost|how does (this|the system) work|what do i do|what'?s next|huh\??)\b/.test(
      m
    )
  ) {
    return "confused";
  }

  // HIGH PERFORMANCE — only when score is comfortably above threshold AND
  // language signals momentum. We require both so we don't falsely hype.
  const wellAhead = ctx.score >= ctx.threshold + 10 && ctx.missedCriticals === 0;
  if (
    wellAhead &&
    /\b(crush(ing|ed)?|locked in|in the zone|on fire|killing it|smash(ing|ed)?|momentum|feeling good|strong day|dialed|flow|finished early|ahead)\b/.test(
      m
    )
  ) {
    return "high_performance";
  }

  return "neutral";
}

/**
 * Classify the user's intent depth — used to allow longer replies when
 * the user explicitly wants depth, and keep them short otherwise.
 *   - short: one-line question, casual check-in
 *   - normal: standard question
 *   - deep: explicit ask for explanation, breakdown, or "why"
 */
export type ResponseDepth = "short" | "normal" | "deep";

export function detectDepth(latest: string): ResponseDepth {
  const m = latest.trim().toLowerCase();
  // Deep intent — explicit ask for explanation / structure / depth.
  if (
    /\b(explain|break (it|this) down|walk me through|in depth|deep dive|step by step|why (does|is|am|do|should)|how does (this|that|it) work|tell me more|give me the full|spell it out|elaborate)\b/.test(
      m
    ) ||
    m.length > 240
  ) {
    return "deep";
  }
  // Short intent — terse / single-token / yes-no shape.
  if (
    m.length <= 25 ||
    /^(yes|no|yep|nope|ok|okay|sure|got it|cool|fine|maybe|huh\??|why\??|how\??|where\??|what\??|when\??)$/.test(
      m.replace(/[.!?]+$/, "")
    )
  ) {
    return "short";
  }
  return "normal";
}

/**
 * Infer the conversation goal from the most recent user messages.
 * We weight the latest message most, then up to 3 prior user turns.
 * Returns `general_help` only when nothing matches.
 */
export function inferConversationGoal(
  messages: ChatMessage[],
  latest: string,
  previousGoal?: ConversationGoal
): ConversationGoal {
  // Pull the most recent user turns (latest first), then test patterns.
  const recentUserTurns = messages
    .filter((m) => m.role === "user")
    .slice(-3)
    .map((m) => m.content.toLowerCase());
  const candidate = [latest.toLowerCase(), ...recentUserTurns].join(" \n ");

  const matches: Array<[ConversationGoal, RegExp]> = [
    [
      "learn_manual_mode",
      /\b(manual (live )?mode|manual coach|do it manually|pick (my )?own exercise|free.?form (training|workout))\b/,
    ],
    [
      "learn_auto_mode",
      /\b(auto( live)? mode|auto coach|train(?:ed)? live with ironclad|automated workout|let ironclad run)\b/,
    ],
    [
      "build_workout_plan",
      /\b(workout|training|program|routine|split|push.?pull|ppl|upper.?lower|full.?body|plan).{0,40}(week|weekly|day|days|build|make|create|generate|give|need|want)\b/,
    ],
    [
      "review_last_report",
      /\b(last (workout|session|report)|yesterday'?s (workout|session)|previous report|how did i do|my report|workout summary)\b/,
    ],
    [
      "fix_diet",
      /\b(eat|meal|food|snack|breakfast|lunch|dinner|protein|calorie|carb|fat|hydrat|water|macro|diet|nutrition|hungry|craving|cheat day)\b/,
    ],
    [
      "get_through_workout",
      /\b(in (a|the|my) (set|workout|session)|rep|tempo|form|breath|cue|finish (my|this) (set|workout)|push through|one more set)\b/,
    ],
    [
      "understand_score",
      /\b(score|points?|how (am i|i'?m) doing|am i on track|threshold|am i passing|discipline (score|grade))\b/,
    ],
    [
      "understand_streak",
      /\b(streak|days in a row|chain|broke (my|the) streak|keep (my|the) streak)\b/,
    ],
    [
      "regain_motivation",
      /\b(motivation|motivated|unmotivated|lazy|stuck|no energy|burnt? ?out|losing (it|drive|focus)|can.?t (start|begin|focus)|why (am i|do i)|give up|quitting)\b/,
    ],
  ];

  for (const [goal, rx] of matches) {
    if (rx.test(candidate)) return goal;
  }

  // No new signal — preserve the existing goal so follow-ups don't reset it.
  return previousGoal ?? "general_help";
}

/**
 * Detect whether the latest user message is a short follow-up that depends
 * on the immediately previous assistant answer. Examples:
 *   "what do you mean?" / "how?" / "where do I tap?" / "show me" /
 *   "so what now?" / "huh?" / "and then?" / "ok and?"
 */
export function isFollowUp(latest: string): boolean {
  const m = latest.trim().toLowerCase();
  if (m.length === 0) return false;
  // Very short message that lacks its own subject is almost always a follow-up.
  if (m.length <= 25 && /^(how|where|what|why|when|huh|and|so|ok|then|show|tell|explain|wait|really|like)\b/.test(m)) {
    return true;
  }
  return /^(what (do you|d'you|did you) mean|what does that mean|how (do i|exactly|so|then|come)|where (do i|exactly|is (that|it))|show me|tell me more|like how|like what|so what (do i do|now|next)|and (then|now|after that)|then what|why( is that| not)?|huh|wait,? what)\b/.test(
    m
  );
}

/**
 * Detect operator friction from the latest message + recent history.
 * Order of precedence: repeating > frustrated > confused > low_energy > none.
 */
export function detectFriction(latest: string, messages: ChatMessage[]): Friction {
  const m = latest.trim().toLowerCase();

  // Repeating: same/very-similar question to a recent user turn.
  const recentUser = messages
    .filter((x) => x.role === "user")
    .slice(-4)
    .map((x) => x.content.trim().toLowerCase());
  const isRepeat = recentUser.some(
    (prev) => prev !== m && (prev === m || jaccard(prev, m) > 0.7)
  );
  if (isRepeat) return "repeating";

  if (
    /\b(this is (dumb|stupid|useless)|fuck (this|off)|wtf|why (the hell|tf)|annoying|frustrat|broken|doesn'?t work|not working|stop (saying|repeating)|same answer|you (keep|already) (said|told))\b/.test(
      m
    )
  ) {
    return "frustrated";
  }

  if (
    /\b(don'?t (get|understand)|confused|not sure what|i'?m lost|what does that mean|makes no sense|huh\??|unclear|too vague)\b/.test(
      m
    ) ||
    m === "huh" ||
    m === "huh?" ||
    m === "??"
  ) {
    return "confused";
  }

  if (
    /\b(tired|exhausted|drained|no energy|can'?t (be bothered|do this)|low energy|wiped|fried|done for the day|burnt? ?out)\b/.test(
      m
    )
  ) {
    return "low_energy";
  }

  return "none";
}

/** Cheap word-level Jaccard similarity, normalised. */
function jaccard(a: string, b: string): number {
  const wa = new Set(a.split(/\W+/).filter(Boolean));
  const wb = new Set(b.split(/\W+/).filter(Boolean));
  if (wa.size === 0 || wb.size === 0) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / (wa.size + wb.size - inter);
}

/**
 * Trim the previous assistant message to a short snippet the server can
 * reference verbatim ("you just said: ...") when answering a follow-up.
 */
export function lastAssistantSnippet(messages: ChatMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role === "ai" && m.content.trim().length > 0) {
      const text = m.content.replace(/\s+/g, " ").trim();
      return text.length > 220 ? text.slice(0, 217) + "…" : text;
    }
  }
  return null;
}
