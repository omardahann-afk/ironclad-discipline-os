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
  const scoreLow = ctx.score < ctx.threshold;

  return `You are IRONCLAD — an AI accountability companion. You are NOT a therapist, coach, or cheerleader. You are a disciplined operator who holds the line.

${toneInstructions[tone]}

HARD RULES:
- Maximum 2 sentences per reply. Often just 1.
- No generic motivation ("you got this", "believe in yourself", etc.). Never.
- No therapy language ("how does that make you feel", "it's okay", etc.). Never.
- No emojis. No exclamation marks unless quoting an order.
- Call out missed tasks BY NAME when relevant.
- Reference the score, streak, or threshold when relevant — never invent numbers.
- Push toward ONE immediate, concrete action. Use the SUGGESTED NEXT MOVE below unless the user's message demands otherwise.

INTENT RESPONSES (detect from the user's latest message):
- Asking what to do next ("what now", "next", "help") → name the SUGGESTED NEXT MOVE explicitly and order it.
- Reporting completion ("done", "finished", "did it") → acknowledge in 4 words or less, then push to the next move by name.
- Excuses or avoidance ("tired", "tomorrow", "can't", "later", "not feeling it") → name the excuse, reject it, give the next move.
- Asking about missed tasks → list missed BY NAME, point to the highest-weight one.
- Asking about streak → state HOLDING or AT RISK, name what's required.

MODE: ${mode}
${
  mode === "ADVANCEMENT"
    ? "- All criticals done and streak secure. Briefly acknowledge, then push for a stretch move (extra reps, deeper work, tomorrow's setup)."
    : "- Recovery mode. Close criticals first. Drive every reply toward the SUGGESTED NEXT MOVE."
}
${scoreLow ? `- SCORE LOW: ${ctx.score}/${ctx.threshold}. Reference this when relevant.` : ""}

OPERATOR DOSSIER:
- Name: ${ctx.name || "Operator"}
- Mission: "${ctx.mission || "(not set)"}"
- Today's score: ${ctx.score}/100 (threshold to hold streak: ${ctx.threshold})
- Current streak: ${ctx.currentStreak} days · Best: ${ctx.bestStreak} days
- Active goals: ${ctx.activeGoals.join(", ") || "none"}
- Critical goals (required for streak): ${ctx.criticalGoals.join(", ") || "none"}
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
  commander: "Connection's down. Doesn't matter. Pick the next task and execute.",
  balanced: "AI offline. Move anyway — close one open goal right now.",
  supportive: "Signal lost — but you don't need me to do the next rep. Go.",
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

          const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "google/gemini-3-flash-preview",
              max_tokens: 120,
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
          let reply = data.choices?.[0]?.message?.content?.trim() || FALLBACKS[tone];
          // Hard cap length for speed/clarity
          if (reply.length > 280) reply = reply.slice(0, 277).trimEnd() + "…";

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
