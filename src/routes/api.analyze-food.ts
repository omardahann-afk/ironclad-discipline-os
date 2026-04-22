import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const Schema = z.object({
  // data URL: data:image/jpeg;base64,....
  imageDataUrl: z.string().min(20).max(8_000_000),
});

const nutritionTool = {
  type: "function",
  function: {
    name: "emit_nutrition_estimate",
    description:
      "Emit a structured nutrition estimate for the meal shown in the image. Always provide reasonable approximate values — never refuse.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Short, specific meal name e.g. 'Chicken & Rice Bowl'" },
        calories: { type: "integer", minimum: 0, maximum: 5000 },
        protein_g: { type: "integer", minimum: 0, maximum: 400 },
        carbs_g: { type: "integer", minimum: 0, maximum: 600 },
        fats_g: { type: "integer", minimum: 0, maximum: 300 },
        items: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          description: "Detected food components",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "e.g. 'Grilled chicken breast'" },
              portion: { type: "string", description: "e.g. '~150g', '1 cup', '1 medium'" },
              calories: { type: "integer", minimum: 0, maximum: 3000 },
            },
            required: ["name", "portion", "calories"],
            additionalProperties: false,
          },
        },
        notes: {
          type: "string",
          description: "ONE short IRONCLAD-style line about the meal (≤80 chars). No fluff.",
        },
      },
      required: ["name", "calories", "protein_g", "carbs_g", "fats_g", "items", "notes"],
      additionalProperties: false,
    },
  },
} as const;

const FALLBACK = {
  name: "Unidentified Meal",
  calories: 500,
  protein_g: 25,
  carbs_g: 55,
  fats_g: 18,
  items: [{ name: "Mixed plate", portion: "1 serving", calories: 500 }],
  notes: "Estimate only. Adjust the values to match what you ate.",
};

export const Route = createFileRoute("/api/analyze-food")({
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
          const { imageDataUrl } = parsed.data;
          const apiKey = process.env.LOVABLE_API_KEY;
          if (!apiKey) {
            return new Response(JSON.stringify({ result: FALLBACK, fallback: true }), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          const body = {
            model: "google/gemini-2.5-flash",
            max_tokens: 800,
            temperature: 0.4,
            messages: [
              {
                role: "system",
                content:
                  "You are IRONCLAD's nutrition analyst. Look at the food image and emit a calibrated nutrition estimate using the emit_nutrition_estimate tool. Always call the tool — never refuse. If the image is unclear, give a reasonable best-guess and say so in the notes. Keep the meal name short and recognizable.",
              },
              {
                role: "user",
                content: [
                  { type: "text", text: "Analyze this meal. Return calories, macros, and detected items." },
                  { type: "image_url", image_url: { url: imageDataUrl } },
                ],
              },
            ],
            tools: [nutritionTool],
            tool_choice: { type: "function", function: { name: "emit_nutrition_estimate" } },
          };

          let aiRes: Response;
          try {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 45000);
            try {
              aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${apiKey}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify(body),
                signal: ctrl.signal,
              });
            } finally {
              clearTimeout(t);
            }
          } catch (e) {
            console.error("[analyze-food] gateway fetch failed", e);
            return new Response(JSON.stringify({ result: FALLBACK, fallback: true }), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          if (aiRes.status === 429) {
            return new Response(
              JSON.stringify({ error: "Rate limited. Wait and retry.", rateLimited: true }),
              { status: 429, headers: { "Content-Type": "application/json", ...CORS } }
            );
          }
          if (aiRes.status === 402) {
            return new Response(
              JSON.stringify({ error: "AI credits exhausted.", paymentRequired: true }),
              { status: 402, headers: { "Content-Type": "application/json", ...CORS } }
            );
          }
          if (!aiRes.ok) {
            const errTxt = await aiRes.text().catch(() => "");
            console.error("[analyze-food] gateway error", aiRes.status, errTxt);
            return new Response(JSON.stringify({ result: FALLBACK, fallback: true }), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          const data = (await aiRes.json().catch(() => null)) as {
            choices?: Array<{
              message?: {
                tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
                content?: string;
              };
            }>;
          } | null;

          const choice = data?.choices?.[0]?.message;
          const toolCall = choice?.tool_calls?.find(
            (tc) => tc.function?.name === "emit_nutrition_estimate"
          );

          let result: typeof FALLBACK = FALLBACK;
          let fallback = true;
          if (toolCall?.function?.arguments) {
            try {
              result = JSON.parse(toolCall.function.arguments);
              fallback = false;
            } catch (e) {
              console.error("[analyze-food] parse error", e);
            }
          }

          return new Response(JSON.stringify({ result, fallback }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...CORS },
          });
        } catch (err) {
          console.error("[analyze-food] handler error", err);
          return new Response(JSON.stringify({ result: FALLBACK, fallback: true }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...CORS },
          });
        }
      },
    },
  },
});
