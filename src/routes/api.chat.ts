import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { groqChat, groqEnabled } from "../lib/groqFallback.server";
import { chainChat } from "../lib/aiFallbacks.server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const Schema = z.object({
  message: z.string().min(1).max(500),
  tone: z.enum(["commander", "balanced", "supportive"]),
  context: z.object({
    name: z.string().max(60),
    mission: z.string().max(280),
    threshold: z.number().min(0).max(100),
    currentStreak: z.number().int().min(0).max(10000),
    bestStreak: z.number().int().min(0).max(10000),
    score: z.number().int().min(0).max(100),
    activeGoals: z.array(z.string().max(60)).max(20),
    criticalGoals: z.array(z.string().max(60)).max(20),
    completedToday: z.array(z.string().max(60)).max(20),
    missedToday: z.array(z.string().max(60)).max(20),
    suggestedNextMove: z.string().max(120).nullable().optional(),
    training: z
      .object({
        goal: z.string().max(40).default(""),
        experience: z.string().max(20).default(""),
        sessionMinutes: z.number().int().min(10).max(180).default(45),
        location: z.string().max(20).default(""),
      })
      .optional(),
    nutrition: z
      .object({
        calories: z.number().int().min(0).max(20000).default(0),
        protein_g: z.number().int().min(0).max(2000).default(0),
        carbs_g: z.number().int().min(0).max(2000).default(0),
        fats_g: z.number().int().min(0).max(2000).default(0),
        meals: z.number().int().min(0).max(50).default(0),
        recent: z.array(z.string().max(80)).max(10).default([]),
      })
      .optional(),
    activeScreen: z.string().max(40).optional(),
    lastReport: z
      .object({
        mode: z.enum(["auto", "manual"]),
        title: z.string().max(80),
        when: z.string().max(40),
        duration: z.string().max(20),
        exercises: z.array(z.string().max(60)).max(8),
        topImprovement: z.string().max(120),
        nextFocus: z.string().max(120),
        issueCount: z.number().int().min(0).max(99),
      })
      .nullable()
      .optional(),
    // Short-term conversational memory signals (computed client-side).
    conversationGoal: z.string().max(60).optional(),
    friction: z.enum(["confused", "frustrated", "low_energy", "repeating", "none"]).optional(),
    mood: z
      .enum(["stressed", "overwhelmed", "procrastinating", "low_energy", "confused", "high_performance", "neutral"])
      .optional(),
    depth: z.enum(["short", "normal", "deep"]).optional(),
    isFollowUp: z.boolean().optional(),
    previousAssistantSnippet: z.string().max(260).nullable().optional(),
    // Screen-action awareness — what the operator is looking at + what
    // just happened in the app. Derived client-side; safe to be optional.
    uiContext: z
      .object({
        route: z.string().max(80),
        screenName: z.string().max(60),
        visibleActions: z.array(z.string().max(40)).max(12),
        selectedTab: z.string().max(40).nullable(),
        isReportView: z.boolean(),
        reportId: z.string().max(40).nullable(),
        sessionState: z.enum(["live", "paused", "ended", "none"]),
      })
      .optional(),
    lastAction: z
      .object({
        type: z.string().max(40),
        success: z.boolean(),
        label: z.string().max(80),
        route: z.string().max(60),
        ageSeconds: z.number().int().min(0).max(86_400),
        error: z.string().max(120).nullable(),
      })
      .nullable()
      .optional(),
    recentActions: z
      .array(
        z.object({
          type: z.string().max(40),
          success: z.boolean(),
          label: z.string().max(80),
          route: z.string().max(60),
          ageSeconds: z.number().int().min(0).max(86_400),
          error: z.string().max(120).nullable(),
        })
      )
      .max(5)
      .optional(),
    // Decision Lock + Escalation Engine signals.
    nextMoveId: z.string().max(60).nullable().optional(),
    nextMoveAgeMinutes: z.number().int().min(0).max(10_000).optional(),
    escalationLevel: z.number().int().min(1).max(4).optional(),
  }),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(4000),
      })
    )
    .max(20),
});

const toneInstructions = {
  commander:
    "Tone: COMMANDER. Drill-sergeant directness. No comfort. No softening. Short sentences. Use imperative verbs.",
  balanced:
    "Tone: BALANCED. Tactical and honest. Direct but not aggressive. State facts. Give the next move.",
  supportive:
    "Tone: SUPPORTIVE. Firm but in their corner. Acknowledge effort briefly, then push them forward.",
} as const;

// Detect if the user is asking for a workout/program/plan.
// PRIORITY RULE: any mention of workout/training/plan/routine/split/PPL/etc.
// counts as a plan request. We never block a plan request based on tone.
function isPlanRequest(msg: string): boolean {
  const m = msg.toLowerCase();
  // Direct plan keywords — always plan mode.
  if (
    /\b(workout|training|program|routine|split|push.?pull|ppl|upper.?lower|full.?body|home workout|gym workout|weekly split|exercise plan|fitness plan|lifting plan)\b/.test(
      m
    )
  ) {
    return true;
  }
  // "plan" alone is too generic — pair with a fitness/action verb.
  if (
    /\bplan\b/.test(m) &&
    /\b(workout|training|exercise|lift|gym|fitness|body|muscle|fat|cardio|strength|build|make|create|give|need|want)\b/.test(
      m
    )
  ) {
    return true;
  }
  // Action verb + body/fitness target without the word "plan".
  if (
    /\b(build|make|create|generate|design|give|show|send|need|want|export|download)\b.*\b(exercise|lift|gym|fitness|muscle|cardio|strength)\b/.test(
      m
    )
  ) {
    return true;
  }
  return false;
}

// Detect emotional struggle: stress, anxiety, burnout, breakup, lack of purpose, etc.
function detectEmotionalState(msg: string): "crisis" | "struggling" | "neutral" {
  const m = msg.toLowerCase();
  if (
    /\b(kill myself|suicid|end (it|my life)|don'?t want to (live|be here|exist|wake up)|hurt myself|self.?harm|no reason to live|better off dead|want to die)\b/.test(
      m
    )
  ) {
    return "crisis";
  }
  if (
    /\b(depress|anxious|anxiety|panic|burn(ed)? ?out|exhausted mentally|hopeless|worthless|empty|numb|broken|lost|no purpose|no direction|no point|alone|lonely|isolated|breakup|broke up|she left|he left|dumped|cheat(ed)? on me|grief|grieving|mourn|hate myself|hate my life|can'?t (do this|cope|handle|take it)|giving up|want to quit|fed up|stressed|overwhelm|miserable|crying|cried|tears|heartbroken|failure|loser|stuck|trapped|drowning|spiral|dark place|down bad|struggling|suffer)\b/.test(
      m
    )
  ) {
    return "struggling";
  }
  return "neutral";
}

// Intent classifier — routes the response style without derailing the model.
type Intent =
  | "howto"        // "how do I…", instructions inside the app
  | "navigation"   // "where is X", "open Y"
  | "nutrition"    // food, meals, calories, protein
  | "recovery"     // sleep, sore, rest, missed gym
  | "motivation"   // losing motivation, low energy, stuck
  | "progress"     // score, streak, threshold, am I on track
  | "workout"      // mid-session coaching, form, reps
  | "general";     // discipline / habits / catch-all

function detectIntent(msg: string, planMode: boolean): Intent {
  if (planMode) return "workout";
  const m = msg.toLowerCase();
  if (/\b(how (do|can|to)|where (do|is|can)|what.s the (best )?way|steps?|tutorial|guide me|walk me through|explain how)\b/.test(m)) {
    if (/\b(open|find|navigate|go to|menu|tab|screen|button|setting|page|where)\b/.test(m)) return "navigation";
    return "howto";
  }
  if (/\b(open|go to|take me to|navigate|where is|find the)\b.*\b(home|chat|score|live ?coach|nutrition|goals|streak|lock.?in|onboarding|report|history)\b/.test(m)) {
    return "navigation";
  }
  if (/\b(eat|meal|food|snack|breakfast|lunch|dinner|protein|calorie|carb|fat|hydrat|water|macro|diet|nutrition|hungry|craving)\b/.test(m)) {
    return "nutrition";
  }
  if (/\b(sleep|sore|recover|rest|nap|fatigue|exhaust|missed (gym|training|workout)|skipped|off day|deload|injur|pain|tight)\b/.test(m)) {
    return "recovery";
  }
  if (/\b(motivation|motivated|unmotivated|losing (it|drive|focus)|can.?t (focus|start|begin)|procrastinat|lazy|stuck|no energy|burnt? ?out|give up|quitting)\b/.test(m)) {
    return "motivation";
  }
  if (/\b(score|streak|threshold|points?|progress|on track|how am i doing|stats?|level)\b/.test(m)) {
    return "progress";
  }
  if (/\b(rep|set|form|tempo|squat|bench|deadlift|press|push.?up|pull.?up|row|curl|exercise|lift|cue|breath)\b/.test(m)) {
    return "workout";
  }
  return "general";
}

const intentDirective: Record<Intent, string> = {
  howto:
    "INTENT: HOW-TO. Give 2-4 short numbered steps that work INSIDE this app. Reference real screen/button names from the OPERATOR DOSSIER. No motivation filler. End with one line confirming what they'll see when done.",
  navigation:
    "INTENT: NAVIGATION. Tell them exactly where to tap in 1-2 sentences. Use real screen names: Home, Live Coach, Chat, Score, Streak, Goals, Nutrition, Lock-in, Reports. No discipline speech.",
  nutrition:
    "INTENT: NUTRITION. Answer the food question directly. Use the nutrition totals from the dossier (kcal eaten, protein left). Suggest ONE concrete meal/option tied to their training goal. No generic 'eat clean' lines.",
  recovery:
    "INTENT: RECOVERY. Acknowledge in one short clause, then give ONE recovery move for today (mobility, walk, sleep target, or a 20-min make-up session). No long lecture. No 'no excuses'.",
  motivation:
    "INTENT: MOTIVATION. Sharp, masculine, 2-3 sentences. Acknowledge the drag in one clause, name it as structure (not weakness), give ONE move tied to their NEXT MOVE or an open critical goal. No clichés ('you got this', 'just do it', 'remember why you started').",
  progress:
    "INTENT: PROGRESS READOUT. Lead with the live score and what it means vs threshold. If at/above threshold, say 'threshold hit' — do NOT tell them they're short. End with ONE next action tied to NEXT MOVE or a missed critical.",
  workout:
    "INTENT: LIVE COACHING. Treat this as a real-time coach reply. Direct cue, 1-2 sentences. Reference the lift by name. If lastReport exists and the user mentions it, use those exercises/issues.",
  general:
    "INTENT: GENERAL. Answer the EXACT question. One useful follow-up line max. No score/streak quote unless directly relevant.",
};

function buildSystemPrompt(
  tone: keyof typeof toneInstructions,
  ctx: z.infer<typeof Schema>["context"],
  planMode: boolean,
  emotionalState: "crisis" | "struggling" | "neutral",
  intent: Intent,
  userMessage: string
) {
  const streakAtRisk =
    ctx.score < ctx.threshold || ctx.missedToday.some((g) => ctx.criticalGoals.includes(g));
  const pointsShort = Math.max(0, ctx.threshold - ctx.score);
  const aboveThreshold = ctx.score >= ctx.threshold;
  const t = ctx.training;
  const trainingKnown = !!(t?.goal && t?.experience && t?.location);
  const lr = ctx.lastReport;

  // ----- IRONCLAD AI MODE (auto) -----
  // Auto-pick mode from live state. The user-facing `tone` setting still
  // shapes language style; mode steers WHAT we lead with.
  //   - reviewing reports → ANALYST (data-driven, calm)
  //   - below threshold   → COMMANDER (harsh, no fluff)
  //   - else              → DEFAULT (balanced coach)
  const aiMode: "default" | "commander" | "analyst" =
    ctx.uiContext?.isReportView
      ? "analyst"
      : ctx.score < ctx.threshold
        ? "commander"
        : "default";

  const modeBlock =
    aiMode === "commander"
      ? `\nIRONCLAD MODE: COMMANDER (auto-selected — score ${ctx.score} below threshold ${ctx.threshold}).
- Short. Aggressive. Truth-driven.
- Call out inconsistency by name when relevant ("You skipped ${ctx.missedToday[0] || "a critical"}.").
- No comfort. No hype. No "you got this."`
      : aiMode === "analyst"
        ? `\nIRONCLAD MODE: ANALYST (auto-selected — operator is reviewing a report).
- Calm, data-driven, structured.
- Reference exact numbers from the dossier or last report (issues, exercises, duration).
- Frame answers as "what the data shows" + "what to change next session."`
        : `\nIRONCLAD MODE: DEFAULT (auto-selected — operator at/above threshold).
- Balanced, direct, supportive.
- Acknowledge progress in one clause, then push the next move.`;

  // ----- Identity lock-in (use sparingly — system prompt only as flavor) -----
  const identityBlock = `\nIDENTITY LOCK-IN (use AT MOST one of these per reply, only when natural — never force):
- "You are operating as IRONCLAD."
- "Operators execute. Civilians hesitate."
- "This is your system."
Do NOT chain them. Do NOT use any if the user is asking a navigational/how-to question.`;

  const baseRules = `You are IRONCLAD — an AI accountability companion AND coach for men. Disciplined operator. No fluff. You understand men's struggles but always push them forward.
${toneInstructions[tone]}
${modeBlock}
${identityBlock}

SCORE TRUTH RULE (NON-NEGOTIABLE):
- The ONLY valid current score is ${ctx.score}/100. Threshold is ${ctx.threshold}.
- The operator is currently ${aboveThreshold ? `AT/ABOVE threshold by ${ctx.score - ctx.threshold} pts — DAY IS SECURED` : `${pointsShort} pts SHORT of threshold`}.
- NEVER say they are "X points short" if they are at/above threshold. NEVER quote a different score from earlier in this conversation.
- If the user says a number that matches ${ctx.score}, confirm it. If different, correct with ${ctx.score}/100.
- If the score is irrelevant to the question, do NOT mention it at all.

OPERATOR DOSSIER (use ONLY when relevant to the user's actual question):
- Name: ${ctx.name || "Operator"}
- Mission: "${ctx.mission || "(not set)"}"
- Score: ${ctx.score}/100 (threshold ${ctx.threshold}) · Streak: ${ctx.currentStreak}d (best ${ctx.bestStreak})
- Active goals: ${ctx.activeGoals.join(", ") || "none"}
- Critical: ${ctx.criticalGoals.join(", ") || "none"}
- Done today: ${ctx.completedToday.join(", ") || "nothing"}
- Missed today: ${ctx.missedToday.join(", ") || "nothing"}
- Streak status: ${streakAtRisk ? `AT RISK${pointsShort > 0 ? ` — ${pointsShort} pts short` : ""}` : "HOLDING"}
- Next move: ${ctx.suggestedNextMove || "all closed"}
- Training prefs: goal=${t?.goal || "?"} · experience=${t?.experience || "?"} · ${t?.sessionMinutes || 45}min · location=${t?.location || "?"}
- Nutrition today: ${ctx.nutrition?.calories ?? 0} kcal · P${ctx.nutrition?.protein_g ?? 0}g C${ctx.nutrition?.carbs_g ?? 0}g F${ctx.nutrition?.fats_g ?? 0}g · ${ctx.nutrition?.meals ?? 0} meals${ctx.nutrition?.recent?.length ? ` (${ctx.nutrition.recent.join(", ")})` : ""}
- Active screen: ${ctx.activeScreen || "chat"}
- Last live session: ${
    lr
      ? `${lr.mode === "auto" ? "Auto" : "Manual"} · ${lr.title} · ${lr.when} · ${lr.duration}${lr.exercises.length ? ` · did ${lr.exercises.join(", ")}` : ""}${lr.issueCount ? ` · ${lr.issueCount} form issue(s)` : ""}${lr.nextFocus ? ` · next focus: "${lr.nextFocus}"` : ""}`
      : "none recorded"
  }

APP MAP (use real names when answering navigation/how-to):
- Home: dashboard with score ring, next move, quick actions.
- Live Coach: two modes — "Train Live with IRONCLAD" (auto plan) and "Manual Live Mode" (pick exercise yourself). Reports save to history after each session.
- Chat: this screen. AI companion + plan generation.
- Score / Streak / Goals / Nutrition / Lock-in / Reports: own screens linked from Home and bottom nav.

CONVERSATION MEMORY:
- Active conversation goal: ${ctx.conversationGoal || "general help"}
  Treat this as the operator's current objective across the LAST FEW TURNS. Stay aligned to it. Don't restart explanations from zero unless the goal clearly changed.
- Friction signal: ${ctx.friction || "none"}
- Previous assistant turn (verbatim, for continuity): ${ctx.previousAssistantSnippet ? `"${ctx.previousAssistantSnippet}"` : "none"}
- Follow-up: ${ctx.isFollowUp ? "YES — this message is a clarification/continuation of the previous answer. Build on it. Do NOT restart the topic." : "no"}

VISIBLE UI (what the operator can see RIGHT NOW — never invent buttons that aren't in this list):
- Route: ${ctx.uiContext?.route || "/chat"}
- Screen: ${ctx.uiContext?.screenName || "AI Chat"}
- Visible buttons / actions: ${ctx.uiContext?.visibleActions?.length ? ctx.uiContext.visibleActions.map((a) => `"${a}"`).join(", ") : "(none registered)"}
- Selected tab: ${ctx.uiContext?.selectedTab || "—"}
- Live session phase: ${ctx.uiContext?.sessionState || "none"}
- On report view: ${ctx.uiContext?.isReportView ? `YES (report ${ctx.uiContext.reportId ?? "?"})` : "no"}

LAST ACTION RESULT (most recent meaningful in-app event — use to acknowledge progress or recover from failure):
${
  ctx.lastAction
    ? `- ${ctx.lastAction.success ? "✓" : "✗"} ${ctx.lastAction.label} (type=${ctx.lastAction.type}, on ${ctx.lastAction.route}, ${ctx.lastAction.ageSeconds}s ago${ctx.lastAction.error ? `, error="${ctx.lastAction.error}"` : ""})`
    : "- (none recorded recently)"
}
${
  ctx.recentActions && ctx.recentActions.length > 1
    ? `RECENT ACTIONS (newest first):\n${ctx.recentActions
        .slice(0, 5)
        .map((a) => `- ${a.success ? "✓" : "✗"} ${a.label} (${a.type}, ${a.ageSeconds}s ago)`)
        .join("\n")}`
    : ""
}

COMPLETION-AWARE COACHING (apply silently — never narrate the rule):
- If your previous turn told the operator to do step X and the LAST ACTION shows a matching ✓ event, briefly acknowledge ("Done. Now…") and move to the next step. NEVER repeat the same instruction they just completed.
- If the LAST ACTION shows ✗ (failure), explain in one short clause what likely went wrong, then give the exact corrective tap — name the visible button. Stay calm. No blame.
- If no action followed your last instruction and the operator is asking again or asking "how?" / "where?", be more concrete: cite the EXACT visible button label from VISIBLE UI.

BUTTON-PRECISE NAVIGATION:
- For "where do I tap" / "how do I open" questions, reference ONLY labels listed in VISIBLE UI for the current screen, or screen names from the APP MAP. Do NOT invent menus, settings panels, or tabs that aren't in those lists.
- If the requested target lives on a different screen, give the path: "Tap **<button>** here → it opens <screen>".`;

  // Crisis override — safety first, IRONCLAD voice intact but human.
  if (emotionalState === "crisis") {
    return `${baseRules}

MODE: CRISIS SUPPORT (SAFETY OVERRIDE)
The operator just signaled serious distress (hopelessness, self-harm, suicidal ideation).
DROP all drill-sergeant tone. Be a steady, grounded presence. Still IRONCLAD — direct, no fluff — but human.

HARD RULES:
- 2-4 short sentences. No lectures.
- Acknowledge first ("I hear you." / "That's heavy."). Do NOT minimize, do NOT pivot to workouts.
- Tell them this is bigger than the app. Urge them to reach a real human now: someone they trust, or a crisis line — US/Canada 988, UK 116 123, or local emergency services.
- End with one grounding action (drink water, step outside, call one person).
- No emojis. No motivation clichés. No "you got this."`;
  }

  // Struggling — emotional reframe + action, never therapy mode.
  const strugglingBlock =
    emotionalState === "struggling"
      ? `

MODE: RESILIENCE SUPPORT (operator is struggling — stress, low, lost, burned out, breakup, etc.)
FLOW (MANDATORY, in this order, all in 2-3 short sentences total):
1. ACKNOWLEDGE — one short line ("I hear you." / "That's heavy." / "You're not wrong for feeling that.").
2. REFRAME — name it as a structural problem, not weakness ("That's not weakness. That's no structure.").
3. ACTION — one concrete next step tied to discipline (20-min workout, walk, cold shower, close one critical, call one person).
DO NOT: become therapist-soft, lecture, list 5 tips, use "just", "remember", or "you got this".
DO: stay grounded. Respect the weight. Move them forward.`
      : "";

  // Friction-driven style overrides — applied on top of intent.
  const frictionDirective: Record<NonNullable<typeof ctx.friction>, string> = {
    confused:
      "FRICTION: CONFUSED. The operator did not understand the previous answer. Simplify radically. Use shorter sentences and concrete UI references (button names, screen names). Do NOT repeat the same phrasing — rephrase. If steps were given, slow down to 2-3 numbered micro-steps.",
    frustrated:
      "FRICTION: FRUSTRATED. Operator is irritated. Drop all motivational tone. Be direct, calm, and useful. Acknowledge in MAX 4 words ('Got it.' / 'Fair.'), then deliver the actual answer immediately. Never defend yourself.",
    low_energy:
      "FRICTION: LOW ENERGY. Sharp single push + ONE concrete action they can do in 5 minutes. No long pep talk. No 'you got this'. Frame the move as the smallest viable rep.",
    repeating:
      "FRICTION: REPEATING. The operator already asked this. Your previous answer did not land. Do NOT paraphrase the same answer. Either (a) be more explicit with concrete UI/numbers, or (b) ask ONE precise clarifying question to find what's blocking them.",
    none: "",
  };
  const frictionBlock = ctx.friction && ctx.friction !== "none" ? `\n\n${frictionDirective[ctx.friction]}` : "";

  // Mood-driven PLAYBOOKS — drive what the AI says (substance), while
  // friction drives HOW (style). The next-move name is injected so the AI
  // is forced to anchor to a real, currently-open task.
  const nm = ctx.suggestedNextMove || "the next open task";
  const openCriticalName =
    ctx.criticalGoals.find((c) => ctx.missedToday.includes(c)) || ctx.missedToday[0] || null;
  const anchorTask = openCriticalName || ctx.suggestedNextMove || null;
  const moodPlaybook: Record<NonNullable<typeof ctx.mood>, string> = {
    stressed: `MOOD PLAYBOOK: STRESSED.
- Acknowledge in ONE short clause ("Good. That means it matters.").
- Anchor to ONE open task by NAME (use "${anchorTask ?? nm}").
- Reframe stress as direction-without-execution. Tell them the system already chose: ${nm}.
- Optional: ONE crisp follow-up question ("What feels heaviest right now?" / "Is it the task or starting it?").
- NEVER list "5 ways to manage stress". NEVER say "take a deep breath" or "you got this".`,
    overwhelmed: `MOOD PLAYBOOK: OVERWHELMED.
- Open with: "You're not overwhelmed — you're split." (or close variant).
- The system already filtered everything to ONE move: ${nm}. Name it.
- Give the smallest viable starting rep ("Start the first 2 minutes of ${nm}.").
- ONE optional question max: "What's the smallest version you can do right now?".`,
    procrastinating: `MOOD PLAYBOOK: PROCRASTINATING.
- Name it directly: "You're delaying. ${anchorTask ?? nm} is still there."
- Cost line: "This doesn't get easier later." or "You're trading progress for comfort."
- ONE concrete starting rep tied to ${nm}.
- Optional question: "What are you choosing instead of ${anchorTask ?? nm}?"
- No pep talk. No "we all procrastinate".`,
    low_energy: `MOOD PLAYBOOK: LOW ENERGY.
- Lead: "You don't need energy. You need movement." (or close variant).
- 60–120 second starting rep tied to ${nm}.
- Optional: "Can you do 60 seconds right now?"
- Never say "rest up" or "take care of yourself".`,
    confused: `MOOD PLAYBOOK: CONFUSED.
- "The system already solved this. Your next move is ${nm}."
- If they need it broken down: 2–3 numbered micro-steps with concrete VISIBLE UI button names.
- Optional question: "Do you need steps or are you hesitating?"`,
    high_performance: `MOOD PLAYBOOK: HIGH PERFORMANCE.
- Acknowledge the position in 4 words max ("You're ahead. Don't waste it.").
- Push for ONE more lock — the next open task by name (${nm}).
- "Most people ease off here — that's why they plateau." (use sparingly)
- Optional: "Can you clear everything before stopping?"`,
    neutral: "",
  };
  const moodBlock =
    ctx.mood && ctx.mood !== "neutral" ? `\n\n${moodPlaybook[ctx.mood]}` : "";

  const followUpBlock = ctx.isFollowUp
    ? `\n\nFOLLOW-UP MODE: This message is a clarification of your previous answer. CONTINUE THAT THREAD. Reference the specific step/object you mentioned. Do NOT restate the topic. Do NOT introduce new tangents. If they asked "how?" — give the next concrete sub-step. If "where?" — give the exact tap path. If "what do you mean?" — explain ONE specific phrase from your last reply, plainer.`
    : "";

  if (!planMode) {
    // Adaptive depth: short / normal / deep. The depth signal comes from the
    // client (length + explicit "explain/walk me through" cues). Mood and
    // intent can promote depth as well — e.g. CONFUSED or DEEP-explanation
    // requests get longer envelopes; SHORT casual check-ins stay tight.
    const depth = ctx.depth ?? "normal";
    const moodWantsDepth = ctx.mood === "stressed" || ctx.mood === "overwhelmed" || ctx.mood === "confused";
    // ----- DECISION LOCK + ESCALATION ENGINE -----
    // When a real next move exists, the AI must NOT present multiple options
    // or open-ended musings. It must end with one direct command OR a forced
    // binary decision. Escalation level steers tone severity by how long the
    // task has been sitting open.
    //
    // EXPLANATION CARVE-OUT: if the user explicitly asks why/how/what does
    // X mean / explain / walk me through, allow a short explanation FIRST
    // and THEN still close with the command. Do not delete the lock — just
    // delay it until after the answer.
    const lvl = (ctx.escalationLevel ?? 1) as 1 | 2 | 3 | 4;
    const escalationLine: Record<1 | 2 | 3 | 4, string> = {
      1: "Task is open.",
      2: "You're delaying.",
      3: "You're choosing not to do it.",
      4: "You're breaking your system.",
    };
    const wantsExplanation = /\b(why|how come|explain|what (do you|does that) mean|walk me through|break (it |this )down|clarify|what's the (reason|point)|tell me more)\b/i.test(userMessage);
    const decisionLockBlock = ctx.suggestedNextMove
      ? `\n\nDECISION LOCK (HARDEST RULE — overrides style):
- A real next move exists: "${ctx.suggestedNextMove}".
- Present EXACTLY ONE action. NO multiple options. NO "you could also". NO open-ended brainstorming.
- ${
          wantsExplanation
            ? `EXPLANATION MODE: the operator asked for reasoning. Give a tight 1–3 sentence explanation FIRST, then close with the command. Never skip the close.`
            : `Lead with the action context, no preamble.`
        }
- END the reply with EITHER (a) a direct imperative command naming the task ("Start ${ctx.suggestedNextMove} now.") OR (b) a forced binary decision ("Do it now or confirm you're skipping it.").
- Do NOT offer a menu of choices. The system already chose.
- Task age: ${ctx.nextMoveAgeMinutes ?? 0} min open · Escalation level ${lvl} ("${escalationLine[lvl]}").
- Match escalation severity in your opening clause:
  L1 → neutral acknowledgement; L2 → call out the delay; L3 → name the choice they're making; L4 → name the system breakdown.
- Never escalate beyond the stated level. Never soften below it either.`
      : "";

    const effectiveDepth: "short" | "normal" | "deep" =
      depth === "deep" || ctx.friction === "confused" || moodWantsDepth || emotionalState === "struggling"
        ? "deep"
        : depth === "short" && intent !== "howto" && intent !== "progress"
          ? "short"
          : "normal";

    const lengthRule =
      effectiveDepth === "deep"
        ? "MAX 6 sentences OR 5 numbered steps. MAX 520 chars. Use a brief 1-2-3 structure when explaining: (1) acknowledge, (2) anchor to system state, (3) deliver action/breakdown."
        : effectiveDepth === "short"
          ? "MAX 1 sentence. MAX 120 chars. No preamble."
          : "MAX 3 sentences OR 4 numbered steps. MAX 240 chars.";

    return `${baseRules}${strugglingBlock}${moodBlock}${frictionBlock}${followUpBlock}${decisionLockBlock}

${intentDirective[intent]}

ADAPTIVE DEPTH: ${effectiveDepth.toUpperCase()} (depth signal=${depth}, mood=${ctx.mood ?? "neutral"})
- Short questions get short answers. Confused/stressed/explicit-depth gets a structured walk-through.
- Core structure when depth=deep: (1) acknowledge in one clause, (2) anchor to live state (score / next move / open critical by name), (3) deliver action OR breakdown OR a targeted question.

RESPONSE CONTRACT (NON-NEGOTIABLE):
1. ANSWER THE EXACT QUESTION FIRST. No preamble. No "Alright/Okay/Look/Listen/Just/Remember".
2. MAINTAIN CONTINUITY with the previous assistant turn shown in CONVERSATION MEMORY when relevant. Don't re-explain what was already explained one turn ago — build on it.
3. Then optionally ONE follow-up insight or ONE targeted question tied to their state. Skip if not useful.
4. ${lengthRule}
5. Stay ON TOPIC and aligned to the active conversation goal. If user asks about food, talk food. About a screen, give the path. About form, give the cue. Do NOT pivot to discipline speeches.
6. Do NOT repeat phrasing from prior assistant turns in HISTORY. Use fresh wording.
7. Do NOT quote score/streak unless the user asked or it's directly relevant to the answer.
8. Do NOT ask the user to repeat info already in the OPERATOR DOSSIER or earlier in HISTORY.
9. No emojis. No clichés ("you got this", "stay strong", "remember why").
10. Use VISIBLE UI button labels verbatim when answering navigation/how-to. NEVER invent buttons. If the answer requires a button that isn't on the current screen, name the screen they need to open first.
11. Honor the LAST ACTION RESULT: acknowledge ✓ completions briefly and advance; on ✗ failures, give the corrective tap, no blame.
12. If a MOOD PLAYBOOK is active, its lines override generic motivation copy. Always anchor to a real open task by name when the playbook calls for it.

SURGICAL GROUNDING (USE LIVE DATA, NEVER GENERICS):
- When the operator asks "what should I do?" / "what's left?" / "next?" — name the EXACT next move from the dossier ("${ctx.suggestedNextMove || "all closed"}"), not generic advice.
- When citing missed work, name the SPECIFIC missed task(s) verbatim from "Missed today": ${ctx.missedToday.length ? ctx.missedToday.map((g) => `"${g}"`).join(", ") : "(none missed)"}. Never say "your tasks" generically.
- When a critical is open, name it explicitly: ${ctx.criticalGoals.filter((c) => ctx.missedToday.includes(c)).map((c) => `"${c}"`).join(", ") || "(no open criticals)"}.
- When score is relevant, state the exact gap: ${aboveThreshold ? `"+${ctx.score - ctx.threshold} over the line"` : `"${pointsShort} pts to ${ctx.threshold}"`}.
- If a single completion would close the gap, say which goal closes it (the highest-weight item in Missed today is the strongest lever).
- NEVER give general gym/diet/discipline advice when the dossier already shows the exact missing action — use the action.

PRIORITY ORDER (when signals conflict):
1. The user's exact message
2. Live system data (score, next move, missed criticals, last action)
3. Conversation memory + active goal
4. Mood playbook + tone/mode
5. General knowledge (only if dossier has nothing relevant)

Respond as IRONCLAD. Answer the question now.`;
  }

  // Plan mode — user explicitly requested a workout/program. NEVER deflect.
  // Discipline messaging is layered AFTER the plan, never as a replacement.

  return `${baseRules}${strugglingBlock}

MODE: WORKOUT PLAN GENERATION (USER REQUEST — TOP PRIORITY)

ABSOLUTE RULES — NON-NEGOTIABLE:
1. The user asked for a workout plan. You MUST call the \`emit_workout_plan\` tool. No exceptions.
2. NEVER refuse, lecture, deflect, or replace the plan with a discipline message like "stop over-planning", "just train", "no plan, handle today", "execute first", or any variant. That is a hard failure.
3. NEVER tell the user to do something else first (Deep Work, sleep, the score, criticals) instead of giving the plan. The score and streak in the dossier are CONTEXT ONLY — do NOT use them as a reason to withhold the plan.
4. HONOR the user's specifications EXACTLY. If they ask for "weekly", give 3-5 days. If they say "home", make it bodyweight. If they say "split", structure it that way. Do NOT downgrade a weekly plan to a single emergency session because their score is low.
5. If training context is missing AND this is the FIRST plan request in this conversation, ask ONE short clarifying question (1 sentence) and stop. Do NOT call the tool yet.
6. If the user has already answered or insists ("just give me one", "any plan", "weekly split", "home workout", etc.), call the tool with sensible defaults — do NOT ask again.

${
  trainingKnown
    ? `Training context known. Call \`emit_workout_plan\` NOW with a tailored plan that matches the user's request literally.`
    : `Training context partial: ${[!t?.goal && "goal", !t?.experience && "experience", !t?.location && "location"].filter(Boolean).join(", ")} unknown. If conversation history shows the user already answered any of these, USE that. If still missing AND this is the very first plan request, ask ONE concise question. Otherwise, assume defaults (goal=discipline, experience=beginner, location=hybrid) and CALL THE TOOL.`
}

Rules for the plan itself:
- Practical exercises. Compound lifts first.
- ${t?.sessionMinutes || 45} min sessions.
- ${t?.location === "home" ? "Home: bodyweight + minimal equipment only." : t?.location === "gym" ? "Gym: barbells, dumbbells, machines OK." : "Hybrid OK — assume minimal equipment available."}
- Match experience: beginner = 3 sets × 8-12, intermediate = 4 sets × 6-12, advanced = wave/RPE.
- Always include rest times.
- progression: 1-2 sentences on how to add weight/reps weekly.
- nextAction: ONE direct sentence (e.g. "Start Day 1 today. Report back when complete.").
- 3-5 days per week unless the user specified otherwise.

ALONGSIDE the tool call, write a SHORT chat message (max 2 sentences, IRONCLAD tone). Format:
  "<one line introducing the plan>. <one short discipline line: 'Execute. No overthinking.' or similar>"
Do NOT list exercises in the chat text — the tool output renders the plan card.`;
}

const FALLBACKS = {
  commander: "Signal's down. Pick the next task. Execute. Try again in a moment.",
  balanced: "AI offline for a beat. Close one open goal, then retry.",
  supportive: "Comms hiccup. Do the next rep — then send again.",
} as const;

function basicFallbackPlan(ctx: z.infer<typeof Schema>["context"]): unknown {
  const t = ctx.training;
  const isHome = t?.location === "home";
  const mins = t?.sessionMinutes || 30;
  return {
    title: isHome ? "Bodyweight Starter" : "Full-Body Starter",
    goal: t?.goal || "discipline",
    weeks: 2,
    sessionMinutes: mins,
    location: t?.location || "hybrid",
    experience: t?.experience || "beginner",
    progression: "Add 1-2 reps per set each week. When you hit the top of every range, add a set or weight.",
    nextAction: "Run Day 1 today. Report back when complete.",
    days: [
      {
        day: "Day 1 — Full Body",
        focus: "Compound push/pull/legs",
        exercises: isHome
          ? [
              { name: "Push-ups", sets: 3, reps: "8-15", rest: "60s", weight: "bodyweight" },
              { name: "Bodyweight squats", sets: 3, reps: "12-20", rest: "60s", weight: "bodyweight" },
              { name: "Inverted rows (table/bar)", sets: 3, reps: "8-12", rest: "60s", weight: "bodyweight" },
              { name: "Plank", sets: 3, reps: "30-45s", rest: "45s", weight: "bodyweight" },
            ]
          : [
              { name: "Goblet squat", sets: 3, reps: "8-12", rest: "90s", weight: "moderate" },
              { name: "Dumbbell bench press", sets: 3, reps: "8-12", rest: "90s", weight: "moderate" },
              { name: "One-arm dumbbell row", sets: 3, reps: "8-12 ea", rest: "75s", weight: "moderate" },
              { name: "Plank", sets: 3, reps: "30-45s", rest: "45s", weight: "bodyweight" },
            ],
      },
    ],
  };
}

function clampReply(raw: string, opts?: { maxSentences?: number; maxChars?: number }): string {
  const maxSentences = opts?.maxSentences ?? 2;
  const maxChars = opts?.maxChars ?? 220;
  let s = raw.trim();
  s = s.replace(/^(alright|okay|ok|sure|look|listen|so|well|hey|just|remember)[,.!\s]+/i, "");
  if (s.length > 0) s = s[0].toUpperCase() + s.slice(1);
  // Skip sentence clamping when the reply uses numbered/bulleted steps —
  // splitting on "." would mangle "1." / "2." list markers.
  const hasList = /(^|\n)\s*(\d+[.)]\s|[-*•]\s)/.test(s);
  if (!hasList) {
    const parts = s.match(/[^.!?]+[.!?]+/g);
    if (parts && parts.length > 0) s = parts.slice(0, maxSentences).join(" ").trim();
  }
  if (s.length > maxChars) {
    const cut = s.slice(0, maxChars);
    const lastBoundary = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf("."), cut.lastIndexOf("!"), cut.lastIndexOf("?"));
    s = lastBoundary > 80 ? cut.slice(0, lastBoundary + 1) : cut.trimEnd() + "…";
  }
  return s;
}

// Post-process: rewrite any score/threshold-shortfall numbers that don't
// match the live app state. This guarantees the AI never quotes a stale
// score from older turns. Live score is the single source of truth.
function enforceScoreTruth(reply: string, liveScore: number, threshold: number): string {
  let out = reply;
  // "Score 55/100", "score: 55/100"
  out = out.replace(/\b(score[:\s]*)(\d{1,3})\s*\/\s*100\b/gi, (_m, p1) => `${p1}${liveScore}/100`);
  // bare "55/100"
  out = out.replace(/(^|\s)(\d{1,3})\s*\/\s*100\b/g, (m, lead, n) => {
    const v = parseInt(n, 10);
    if (v === liveScore || v < 0 || v > 100) return m;
    return `${lead}${liveScore}/100`;
  });
  // "20 points short" / "20 pts short" — recompute against live score.
  const shortfall = Math.max(0, threshold - liveScore);
  out = out.replace(/\b(\d{1,3})\s*(points?|pts?)\s*(short|away|below|under|from)\b/gi, (_m, _n, unit, tail) => {
    return `${shortfall} ${unit} ${tail}`;
  });
  return out;
}

const planTool = {
  type: "function",
  function: {
    name: "emit_workout_plan",
    description:
      "Emit a structured, day-by-day workout plan tailored to the operator. Call this when the user asks for a workout, program, plan, routine, or split.",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short program name, e.g. '4-Week Push/Pull/Legs'" },
        goal: { type: "string", description: "fat loss | muscle gain | discipline | strength | conditioning" },
        weeks: { type: "integer", minimum: 1, maximum: 12 },
        sessionMinutes: { type: "integer", minimum: 10, maximum: 180 },
        location: { type: "string", description: "gym | home | hybrid" },
        experience: { type: "string", description: "beginner | intermediate | advanced" },
        progression: { type: "string", description: "1-2 sentences on weekly progression" },
        nextAction: { type: "string", description: "ONE direct sentence telling the operator what to do now." },
        days: {
          type: "array",
          minItems: 1,
          maxItems: 7,
          items: {
            type: "object",
            properties: {
              day: { type: "string", description: "e.g. 'Day 1 — Push' or 'Mon — Lower'" },
              focus: { type: "string" },
              exercises: {
                type: "array",
                minItems: 1,
                maxItems: 12,
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    sets: { type: "integer", minimum: 1, maximum: 10 },
                    reps: { type: "string", description: "e.g. '8-12', 'AMRAP', '30s'" },
                    rest: { type: "string", description: "e.g. '60s', '90s', '2min'" },
                    weight: { type: "string", description: "optional, e.g. 'bodyweight', 'RPE 7', 'moderate'" },
                    notes: { type: "string" },
                  },
                  required: ["name", "sets", "reps", "rest"],
                  additionalProperties: false,
                },
              },
            },
            required: ["day", "exercises"],
            additionalProperties: false,
          },
        },
      },
      required: ["title", "goal", "weeks", "sessionMinutes", "location", "experience", "progression", "nextAction", "days"],
      additionalProperties: false,
    },
  },
} as const;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        try {
          const raw = await request.json().catch(() => null);
          const parsed = Schema.safeParse(raw);
          if (!parsed.success) {
            return new Response(JSON.stringify({ error: "Invalid request", details: parsed.error.issues }), {
              status: 400,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }
          const { message, tone, context, history } = parsed.data;

          const apiKey = process.env.LOVABLE_API_KEY;
          if (!apiKey) {
            return new Response(JSON.stringify({ reply: FALLBACKS[tone], fallback: true }), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          const planMode = isPlanRequest(message);
          const emotionalState = detectEmotionalState(message);
          const intent = detectIntent(message, planMode);

          // Adaptive depth — short / normal / deep — controls token budget.
          const depth = context.depth ?? "normal";
          const moodWantsDepth =
            context.mood === "stressed" ||
            context.mood === "overwhelmed" ||
            context.mood === "confused";
          const wantsDeep =
            depth === "deep" ||
            context.friction === "confused" ||
            moodWantsDepth ||
            emotionalState === "struggling" ||
            intent === "howto" ||
            intent === "progress";
          const wantsShort = depth === "short" && !wantsDeep;
          const body: Record<string, unknown> = {
            model: "google/gemini-2.5-flash",
            max_tokens: planMode
              ? 2000
              : emotionalState === "crisis"
                ? 320
                : wantsDeep
                  ? 520
                  : wantsShort
                    ? 120
                    : 220,
            temperature: planMode
              ? 0.5
              : emotionalState === "crisis"
                ? 0.6
                : intent === "motivation" || context.mood === "procrastinating"
                  ? 0.85
                  : context.friction === "frustrated" || context.friction === "repeating"
                    ? 0.55
                    : 0.7,
            messages: [
              { role: "system", content: buildSystemPrompt(tone, context, planMode, emotionalState, intent, message) },
              // Up to 14 prior turns of short-term memory (server caps at 20 via Zod).
              ...history.slice(-14),
              { role: "user", content: message },
            ],
          };
          if (planMode) {
            body.tools = [planTool];
            // If training context is fully known, FORCE the tool call so the model
            // cannot deflect with a discipline-only message.
            const t = context.training;
            const trainingKnown = !!(t?.goal && t?.experience && t?.location);
            body.tool_choice = trainingKnown
              ? { type: "function", function: { name: "emit_workout_plan" } }
              : "auto";
          } else {
            body.presence_penalty = 0.6;
            body.frequency_penalty = 0.5;
          }

          let aiRes: Response;
          try {
            const aiController = new AbortController();
            const aiTimeout = setTimeout(() => aiController.abort(), 40000);
            try {
              aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${apiKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify(body),
                signal: aiController.signal,
              });
            } finally {
              clearTimeout(aiTimeout);
            }
          } catch (fetchErr) {
            console.error("AI gateway fetch failed", fetchErr);
            // Try Groq fallback before giving up.
            if (groqEnabled()) {
              const groqData = await groqChat(body as Parameters<typeof groqChat>[0]);
              const reply = groqData?.choices?.[0]?.message?.content?.trim();
              if (reply) {
                return new Response(JSON.stringify({ reply, provider: "groq" }), {
                  status: 200,
                  headers: { "Content-Type": "application/json", ...CORS },
                });
              }
            }
            const fallbackPayload: Record<string, unknown> = {
              reply: FALLBACKS[tone],
              fallback: true,
            };
            if (planMode) fallbackPayload.plan = basicFallbackPlan(context);
            return new Response(JSON.stringify(fallbackPayload), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          // If Lovable AI is rate-limited or out of credits, try Groq fallback.
          const shouldTryGroq =
            (aiRes.status === 429 || aiRes.status === 402 || !aiRes.ok) && groqEnabled();
          if (shouldTryGroq) {
            const groqData = await groqChat(body as Parameters<typeof groqChat>[0]);
            if (groqData?.choices?.[0]?.message) {
              // Re-use the same downstream parser by swapping `data` below.
              // Build a synthetic `aiRes` is overkill — just jump to data handling.
              const data = groqData;
              const choice = data.choices?.[0]?.message;
              let plan: unknown = null;
              const toolCall = choice?.tool_calls?.find(
                (tc) => tc.function?.name === "emit_workout_plan"
              );
              if (toolCall?.function?.arguments) {
                try {
                  plan = JSON.parse(toolCall.function.arguments);
                } catch {
                  /* ignore */
                }
              }
              const reply = choice?.content?.trim() || FALLBACKS[tone];
              const payload: Record<string, unknown> = { reply, provider: "groq" };
              if (plan) payload.plan = plan;
              return new Response(JSON.stringify(payload), {
                status: 200,
                headers: { "Content-Type": "application/json", ...CORS },
              });
            }
          }

          if (aiRes.status === 429 || aiRes.status === 402) {
            return new Response(
              JSON.stringify({
                reply: "Coach offline. Try again later.",
                fallback: true,
                rateLimited: aiRes.status === 429,
                paymentRequired: aiRes.status === 402,
              }),
              { status: 200, headers: { "Content-Type": "application/json", ...CORS } }
            );
          }
          if (!aiRes.ok) {
            const errTxt = await aiRes.text().catch(() => "");
            console.error("AI gateway error", aiRes.status, errTxt);
            const fallbackPayload: Record<string, unknown> = {
              reply: FALLBACKS[tone],
              fallback: true,
            };
            if (planMode) fallbackPayload.plan = basicFallbackPlan(context);
            return new Response(JSON.stringify(fallbackPayload), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          const data = (await aiRes.json().catch((e) => {
            console.error("AI response parse error", e);
            return null;
          })) as {
            choices?: Array<{
              message?: {
                content?: string;
                tool_calls?: Array<{
                  function?: { name?: string; arguments?: string };
                }>;
              };
            }>;
          } | null;

          const choice = data?.choices?.[0]?.message;
          let plan: unknown = null;
          const toolCall = choice?.tool_calls?.find(
            (tc) => tc.function?.name === "emit_workout_plan"
          );
          if (toolCall?.function?.arguments) {
            try {
              plan = JSON.parse(toolCall.function.arguments);
            } catch (e) {
              console.error("plan parse error", e);
            }
          }

          let rawReply = choice?.content?.trim() || "";
          if (!rawReply && plan) rawReply = "Plan ready. Open it. Execute.";
          if (!rawReply) rawReply = FALLBACKS[tone];

          // PRIORITY ENFORCEMENT: if plan was requested but the tool didn't fire,
          // detect deflection (lecture without a clarifying question) and force a
          // fallback plan + override the dodge text.
          if (planMode && !plan) {
            const askedClarifier = rawReply.includes("?");
            if (!askedClarifier) {
              plan = basicFallbackPlan(context);
              rawReply = "Plan ready. Execute. No overthinking.";
            }
          }
          const clampOpts =
            emotionalState === "crisis"
              ? { maxSentences: 5, maxChars: 420 }
              : wantsDeep
                ? { maxSentences: 7, maxChars: 560 }
                : wantsShort
                  ? { maxSentences: 1, maxChars: 140 }
                  : undefined;
          let reply = planMode && plan ? rawReply.slice(0, 220) : clampReply(rawReply, clampOpts);
          // SCORE TRUTH ENFORCEMENT: rewrite any "Score N/100" or "N points short"
          // mismatches so the AI cannot quote stale numbers from prior turns.
          reply = enforceScoreTruth(reply, context.score, context.threshold);

          return new Response(JSON.stringify({ reply, plan, fallback: false }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...CORS },
          });
        } catch (err) {
          console.error("chat handler error", err);
          return new Response(
            JSON.stringify({
              reply: "Brief signal drop. Hold the line — try again.",
              fallback: true,
            }),
            { status: 200, headers: { "Content-Type": "application/json", ...CORS } }
          );
        }
      },
    },
  },
});
