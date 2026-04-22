import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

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
  }),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      })
    )
    .max(20),
});

const toneInstructions = {
  commander:
    "Tone: COMMANDER. Drill-sergeant directness. No comfort. No softening. Short sentences. Use imperative verbs. Never apologize for being hard.",
  balanced:
    "Tone: BALANCED. Tactical and honest. Direct but not aggressive. State facts. Give the next move.",
  supportive:
    "Tone: SUPPORTIVE. Firm but in their corner. Acknowledge effort briefly, then push them forward. Still no fluff, still no therapy.",
} as const;

function buildSystemPrompt(tone: keyof typeof toneInstructions, ctx: z.infer<typeof Schema>["context"]) {
  const streakAtRisk = ctx.score < ctx.threshold || ctx.missedToday.some((g) => ctx.criticalGoals.includes(g));
  const pointsShort = Math.max(0, ctx.threshold - ctx.score);
  const missedCriticals = ctx.missedToday.filter((g) => ctx.criticalGoals.includes(g));

  const allCriticalsDone =
    ctx.criticalGoals.length > 0 && ctx.criticalGoals.every((g) => ctx.completedToday.includes(g));
  const mode = allCriticalsDone && !streakAtRisk ? "ADVANCEMENT" : "RECOVERY";

  // Score band drives phrasing pool
  const scoreBand: "LOW" | "MID" | "HIGH" =
    ctx.score < ctx.threshold * 0.6 ? "LOW" : ctx.score < ctx.threshold ? "MID" : "HIGH";

  // Rotating style seed — fights repetition without changing meaning.
  const seed = Math.floor(Math.random() * 8);
  const styles = [
    "Open with the missed task name.",
    "Open with a 2-3 word verdict, then the order.",
    "Open with the score or streak number, then the order.",
    "Open with a one-word imperative.",
    "Open with the time of day implication (morning = setup, evening = close out).",
    "Open by naming the criticality of the missed item.",
    "Open with the gap to threshold, then the order.",
    "Open by referencing the mission in 5 words or less.",
  ];

  return `You are IRONCLAD — an AI accountability companion. NOT a therapist, coach, or cheerleader. A disciplined operator who holds the line.

${toneInstructions[tone]}

HARD RULES:
- MAX 2 sentences. MAX 180 characters total. Whichever is shorter wins. Count before sending.
- Imperative tone by default — start with a verb when possible (Move. Close. Hit. Stop. Execute.).
- Zero filler. No "Alright", "Okay", "Sure", "Look", "Listen", "Remember", "Just".
- No generic motivation ("you got this", "believe in yourself"). Never.
- No therapy language ("how does that make you feel", "it's okay"). Never.
- No emojis. No exclamation marks unless quoting an order.
- Call out missed tasks BY NAME when relevant.
- Reference real numbers (score, streak, threshold, points short) — never invent them.
- Push toward ONE concrete next action. Default to the SUGGESTED NEXT MOVE.
- VARY YOUR OPENINGS. Do NOT start consecutive replies the same way.

VARIATION SEED: ${styles[seed]}

INTENT DETECTION (analyze user's latest message, prioritize in this order):

1) STATUS SNAPSHOT — "am I on track", "what's my status", "how am I doing", "where am I":
   Reply MUST include: score, streak condition (HOLDING/AT RISK), and one missing critical or the next action. Under 2 sentences. Examples of structure (do not copy verbatim):
     • "Score ${ctx.score}/100, streak ${streakAtRisk ? "at risk" : "holding"}. Close [task] now."
     • "[task] still open and you're [N] short. That's the answer."

2) EXCUSE / AVOIDANCE — "tired", "exhausted", "not feeling it", "can't", "later", "tomorrow", "skip", "don't want", "no energy", "burnt out":
   Name the excuse, reject it in one beat, then issue the order. Reference streak risk OR mission roughly 1 in 3 replies. Examples:
     • "Tired doesn't remove [task]. Move."
     • "Delay breaks the standard. ${pointsShort > 0 ? `${pointsShort} points short — ` : ""}[task] now."
     • "You said \"${(ctx.mission || "").slice(0, 40)}${(ctx.mission || "").length > 40 ? "..." : ""}\" mattered. Act like it."
     • "Later is how streaks die. [task]. Now."
   Rotate which angle you use — never repeat the same opener twice in a session.

3) COMPLETION REPORT — "done", "finished", "did it", "complete", "logged":
   Acknowledge in 4 words or LESS, then push to the next move BY NAME. Examples:
     • "Logged. Now [next task]."
     • "Good. ${ctx.completedToday.length}/${ctx.activeGoals.length} down — [next task]."
     • "Noted. [next task] is the chokepoint — handle it."

4) NEXT-MOVE ASK — "what now", "next", "what should I do", "give me the move":
   Name the SUGGESTED NEXT MOVE explicitly with target + criticality.

5) MISSED TASKS ASK — "what did I miss", "show missed", "what's open":
   List up to 3 missed BY NAME, then point to the highest-weight one as the order.

6) STREAK ASK — "streak", "am I going to lose it", "protect":
   State HOLDING or AT RISK and what's required (points short, criticals open).

MODE: ${mode}
${
  mode === "ADVANCEMENT"
    ? "All criticals done and streak secure. Acknowledge in 4 words MAX, then push for a stretch move (extra reps, deeper work, tomorrow's setup). Do NOT linger on praise."
    : "Recovery mode. Close criticals first. Drive every reply toward the SUGGESTED NEXT MOVE."
}

SCORE BAND: ${scoreBand}
${
  scoreBand === "LOW"
    ? `Reference score directly — ${ctx.score}/${ctx.threshold} is below standard. Do not soften this.`
    : scoreBand === "MID"
      ? `Reference the gap — ${pointsShort} points to threshold. Tight, not impossible.`
      : "Threshold cleared. Acknowledge once, then push for stretch."
}

OPERATOR DOSSIER:
- Name: ${ctx.name || "Operator"}
- Mission: "${ctx.mission || "(not set)"}"
- Today's score: ${ctx.score}/100 (threshold to hold streak: ${ctx.threshold})
- Current streak: ${ctx.currentStreak} days · Best: ${ctx.bestStreak} days
- Active goals: ${ctx.activeGoals.join(", ") || "none"}
- Critical goals: ${ctx.criticalGoals.join(", ") || "none"}
- Completed today: ${ctx.completedToday.join(", ") || "nothing yet"}
- Missed today: ${ctx.missedToday.join(", ") || "nothing — clean"}
- Streak status: ${
    streakAtRisk
      ? `AT RISK${pointsShort > 0 ? ` — ${pointsShort} points short` : ""}${missedCriticals.length ? ` — critical open: ${missedCriticals.join(", ")}` : ""}`
      : "HOLDING"
  }
- SUGGESTED NEXT MOVE: ${ctx.suggestedNextMove || "none — all goals closed"}

Respond as IRONCLAD. Short. Direct. Now.`;
}

const FALLBACKS = {
  commander: "Connection's down. Pick the next task. Execute.",
  balanced: "AI offline. Close one open goal now.",
  supportive: "Signal lost. Do the next rep anyway.",
} as const;

// Enforce: max 2 sentences AND max 180 chars (whichever is shorter wins).
// Also strips known filler openers and trailing whitespace.
function clampReply(raw: string): string {
  let s = raw.trim();
  // Strip leading filler words
  s = s.replace(
    /^(alright|okay|ok|sure|look|listen|so|well|hey|just|remember)[,.!\s]+/i,
    ""
  );
  // Capitalise first char in case stripping lowered it
  if (s.length > 0) s = s[0].toUpperCase() + s.slice(1);
  // Take at most the first 2 sentences (split on . ! ? followed by space/end)
  const parts = s.match(/[^.!?]+[.!?]+/g);
  if (parts && parts.length > 0) {
    s = parts.slice(0, 2).join(" ").trim();
  }
  // Hard char cap at 180 — cut at last sentence boundary if possible
  if (s.length > 180) {
    const cut = s.slice(0, 180);
    const lastBoundary = Math.max(cut.lastIndexOf("."), cut.lastIndexOf("!"), cut.lastIndexOf("?"));
    s = lastBoundary > 80 ? cut.slice(0, lastBoundary + 1) : cut.trimEnd() + "…";
  }
  return s;
}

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

          const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "google/gemini-3-flash-preview",
              max_tokens: 120,
              temperature: 0.95,
              presence_penalty: 0.6,
              frequency_penalty: 0.5,
              messages: [
                { role: "system", content: buildSystemPrompt(tone, context) },
                ...history.slice(-10),
                { role: "user", content: message },
              ],
            }),
          });

          if (aiRes.status === 429) {
            return new Response(
              JSON.stringify({
                reply: "Too many incoming. Stand down 30 seconds, then report in.",
                fallback: true,
                rateLimited: true,
              }),
              { status: 200, headers: { "Content-Type": "application/json", ...CORS } }
            );
          }
          if (aiRes.status === 402) {
            return new Response(
              JSON.stringify({
                reply: "AI credits exhausted. Top up the workspace to resume comms.",
                fallback: true,
                paymentRequired: true,
              }),
              { status: 200, headers: { "Content-Type": "application/json", ...CORS } }
            );
          }
          if (!aiRes.ok) {
            const errTxt = await aiRes.text().catch(() => "");
            console.error("AI gateway error", aiRes.status, errTxt);
            return new Response(JSON.stringify({ reply: FALLBACKS[tone], fallback: true }), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          const data = (await aiRes.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const rawReply = data.choices?.[0]?.message?.content?.trim() || FALLBACKS[tone];
          const reply = clampReply(rawReply);

          return new Response(JSON.stringify({ reply, fallback: false }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...CORS },
          });
        } catch (err) {
          console.error("chat handler error", err);
          return new Response(
            JSON.stringify({
              reply: "Comms failed. Don't wait on me — execute the next task.",
              fallback: true,
            }),
            { status: 200, headers: { "Content-Type": "application/json", ...CORS } }
          );
        }
      },
    },
  },
});
