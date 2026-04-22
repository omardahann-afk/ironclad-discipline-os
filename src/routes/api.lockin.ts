import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const Schema = z.object({
  tone: z.enum(["commander", "balanced", "supportive"]),
  name: z.string().max(60),
  mission: z.string().max(280),
  dayCount: z.number().int().min(1).max(100000),
  currentStreak: z.number().int().min(0).max(10000),
  bestStreak: z.number().int().min(0).max(10000),
  yesterdayScore: z.number().int().min(0).max(100),
  threshold: z.number().int().min(0).max(100),
  streakHeld: z.boolean(),
  missedYesterday: z.array(z.string().max(60)).max(20),
  missedCriticals: z.array(z.string().max(60)).max(20),
});

const FALLBACKS = {
  commander: {
    held: "Yesterday held. Today doesn't care. Move.",
    risk: "Streak's bleeding. Close the criticals before noon.",
    fresh: "Day one of the rest. Execute.",
  },
  balanced: {
    held: "You held the line yesterday. Do it again.",
    risk: "Streak at risk. Pick the criticals first today.",
    fresh: "New line. Draw it clean.",
  },
  supportive: {
    held: "You showed up yesterday. Same standard today.",
    risk: "You slipped — not fatal. Recover with one critical now.",
    fresh: "Fresh start. One step. Then the next.",
  },
} as const;

function pickFallback(tone: keyof typeof FALLBACKS, ctx: z.infer<typeof Schema>) {
  if (ctx.dayCount <= 1) return FALLBACKS[tone].fresh;
  return ctx.streakHeld ? FALLBACKS[tone].held : FALLBACKS[tone].risk;
}

export const Route = createFileRoute("/api/lockin")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        try {
          const raw = await request.json().catch(() => null);
          const parsed = Schema.safeParse(raw);
          if (!parsed.success) {
            return new Response(JSON.stringify({ error: "Invalid request" }), {
              status: 400,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }
          const ctx = parsed.data;
          const tone = ctx.tone;

          const apiKey = process.env.LOVABLE_API_KEY;
          if (!apiKey) {
            return new Response(JSON.stringify({ message: pickFallback(tone, ctx), fallback: true }), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          const toneDesc = {
            commander: "COMMANDER. Drill-sergeant. No comfort. Imperative verbs.",
            balanced: "BALANCED. Tactical. Direct. State the fact, give the move.",
            supportive: "SUPPORTIVE. Firm but in their corner. No fluff, no therapy.",
          }[tone];

          const status = ctx.dayCount <= 1
            ? "FIRST DAY"
            : ctx.streakHeld
              ? "STREAK PROTECTED"
              : `STREAK AT RISK (yesterday ${ctx.yesterdayScore}/100, threshold ${ctx.threshold}${ctx.missedCriticals.length ? `, missed criticals: ${ctx.missedCriticals.join(", ")}` : ""})`;

          const sys = `You are IRONCLAD — daily lock-in voice. ${toneDesc}

HARD RULES:
- ONE sentence. Maximum 12 words.
- No emojis. No exclamation marks. No generic motivation.
- No "you got this", no therapy language, no clichés.
- If streak protected: acknowledge briefly, then push.
- If at risk: name the slip, demand the recovery move.
- If first day: set the standard, no celebration.
- Never invent numbers. Reference what you're given or stay abstract.

OPERATOR:
- Name: ${ctx.name || "Operator"}
- Mission: "${ctx.mission || "(not set)"}"
- Day: ${ctx.dayCount}
- Current streak: ${ctx.currentStreak}d (best ${ctx.bestStreak}d)
- Status: ${status}

Write the single line now. No preamble. No quotes.`;

          const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "google/gemini-3-flash-preview",
              max_tokens: 60,
              messages: [
                { role: "system", content: sys },
                { role: "user", content: "Lock-in line." },
              ],
            }),
          });

          if (!aiRes.ok) {
            return new Response(JSON.stringify({ message: pickFallback(tone, ctx), fallback: true }), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          const data = (await aiRes.json()) as { choices?: Array<{ message?: { content?: string } }> };
          let message = data.choices?.[0]?.message?.content?.trim() || pickFallback(tone, ctx);
          // strip wrapping quotes if model added them
          message = message.replace(/^["'""]|["'""]$/g, "").trim();
          if (message.length > 140) message = message.slice(0, 137).trimEnd() + "…";

          return new Response(JSON.stringify({ message, fallback: false }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...CORS },
          });
        } catch (err) {
          console.error("lockin handler error", err);
          return new Response(JSON.stringify({ message: "Hold the line.", fallback: true }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...CORS },
          });
        }
      },
    },
  },
});
