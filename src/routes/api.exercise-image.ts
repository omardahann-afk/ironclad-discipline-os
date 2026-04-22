import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const Schema = z.object({
  exercise: z.string().min(1).max(80),
});

export const Route = createFileRoute("/api/exercise-image")({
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
          const { exercise } = parsed.data;
          const apiKey = process.env.LOVABLE_API_KEY;
          if (!apiKey) {
            return new Response(JSON.stringify({ error: "AI not configured" }), {
              status: 503,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          const prompt = `Clean, minimal exercise demonstration illustration of: "${exercise}". Single human silhouette in correct form, side or 3/4 view, simple dark background (deep charcoal), warm amber accent lighting on the figure. No text, no watermark, no clutter, no equipment unless essential to the movement. Editorial training-app style. Professional anatomy.`;

          const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "google/gemini-2.5-flash-image",
              messages: [{ role: "user", content: prompt }],
              modalities: ["image", "text"],
            }),
          });

          if (aiRes.status === 429) {
            return new Response(JSON.stringify({ error: "rate_limited" }), {
              status: 429,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }
          if (aiRes.status === 402) {
            return new Response(JSON.stringify({ error: "payment_required" }), {
              status: 402,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }
          if (!aiRes.ok) {
            const t = await aiRes.text().catch(() => "");
            console.error("image gateway error", aiRes.status, t);
            return new Response(JSON.stringify({ error: "gateway_error" }), {
              status: 502,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          const data = (await aiRes.json()) as {
            choices?: Array<{
              message?: {
                images?: Array<{ image_url?: { url?: string } }>;
              };
            }>;
          };
          const url = data.choices?.[0]?.message?.images?.[0]?.image_url?.url;
          if (!url) {
            return new Response(JSON.stringify({ error: "no_image" }), {
              status: 502,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }
          return new Response(JSON.stringify({ image: url }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...CORS },
          });
        } catch (err) {
          console.error("exercise-image error", err);
          return new Response(JSON.stringify({ error: "server_error" }), {
            status: 500,
            headers: { "Content-Type": "application/json", ...CORS },
          });
        }
      },
    },
  },
});
