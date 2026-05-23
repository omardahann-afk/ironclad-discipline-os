import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { groqChat, groqEnabled } from "../lib/groqFallback.server";
import { chainChat, ollamaEnabled, claudeEnabled } from "../lib/aiFallbacks.server";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

// Either an image OR a text description (or both). At least one required.
const Schema = z
  .object({
    imageDataUrl: z.string().min(20).max(8_000_000).optional(),
    text: z.string().min(1).max(2000).optional(),
    context: z.string().max(500).optional(), // e.g. answer to a clarifying question
  })
  .refine((d) => !!d.imageDataUrl || !!d.text, {
    message: "Provide imageDataUrl or text",
  });

const nutritionTool = {
  type: "function",
  function: {
    name: "emit_nutrition_estimate",
    description:
      "Emit a calibrated nutrition estimate for a meal. Handles complex / mixed / homemade / restaurant meals, multiple items, sauces, drinks. Always provide a best-guess — never refuse.",
    parameters: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Short specific meal name e.g. 'Chicken Shawarma Plate' or 'Burger + Fries + Coke'",
        },
        calories: { type: "integer", minimum: 0, maximum: 5000 },
        protein_g: { type: "integer", minimum: 0, maximum: 400 },
        carbs_g: { type: "integer", minimum: 0, maximum: 600 },
        fats_g: { type: "integer", minimum: 0, maximum: 300 },
        items: {
          type: "array",
          minItems: 1,
          maxItems: 10,
          description:
            "Every distinct component: proteins, carbs, sauces, drinks, sides. Be granular for mixed plates.",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: "e.g. 'Grilled chicken', 'Garlic sauce', 'Coca-Cola'" },
              portion: { type: "string", description: "e.g. '~150g', '1 cup', '2 tbsp', '330ml can'" },
              calories: { type: "integer", minimum: 0, maximum: 3000 },
            },
            required: ["name", "portion", "calories"],
            additionalProperties: false,
          },
        },
        confidence: {
          type: "string",
          enum: ["high", "medium", "low"],
          description:
            "high = clearly identifiable known dish & portion; medium = recognizable but portion uncertain; low = ambiguous, mixed, or hidden ingredients.",
        },
        clarifying_question: {
          type: "string",
          description:
            "ONLY if confidence is 'low' AND ONE specific question would meaningfully improve the estimate (e.g. 'What size was the portion?'). Otherwise empty string.",
        },
        notes: {
          type: "string",
          description:
            "ONE short line (≤80 chars). Mention if it's a rough estimate or what assumptions you made.",
        },
      },
      required: [
        "name",
        "calories",
        "protein_g",
        "carbs_g",
        "fats_g",
        "items",
        "confidence",
        "clarifying_question",
        "notes",
      ],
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
  confidence: "low" as const,
  clarifying_question: "What size was the portion?",
  notes: "Estimate only. Adjust to match what you ate.",
};

const SYSTEM_PROMPT = `You are IRONCLAD's nutrition analyst. You estimate calories and macros for ANY meal — including:
- mixed dishes & plates (shawarma plate, rice bowl with beef and sauce)
- homemade meals (stew, casserole)
- restaurant meals (burger + fries + drink)
- multiple items in one entry
- sauces, dressings, drinks, snacks

Rules:
1. ALWAYS call emit_nutrition_estimate. Never refuse.
2. Break the meal into granular items (protein, carb, sauce, side, drink).
3. If portion is unclear, assume an average adult serving and say so in notes.
4. Set confidence honestly: high / medium / low.
5. Only set clarifying_question (one short question) when confidence is 'low' AND the answer would change the estimate meaningfully. Otherwise empty string.
6. Keep meal name short and recognizable.`;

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
          const { imageDataUrl, text, context } = parsed.data;
          const apiKey = process.env.LOVABLE_API_KEY;
          if (!apiKey) {
            return new Response(JSON.stringify({ result: FALLBACK, fallback: true }), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          // Build user content (text + optional image)
          const userParts: Array<
            | { type: "text"; text: string }
            | { type: "image_url"; image_url: { url: string } }
          > = [];

          if (text && imageDataUrl) {
            userParts.push({
              type: "text",
              text: `Meal description: "${text}"${context ? `\nExtra context: ${context}` : ""}\nAlso analyze the photo below.`,
            });
            userParts.push({ type: "image_url", image_url: { url: imageDataUrl } });
          } else if (imageDataUrl) {
            userParts.push({
              type: "text",
              text: `Analyze this meal photo. Detect every component (proteins, carbs, sauces, drinks, sides) and estimate calories + macros.${context ? `\nExtra context: ${context}` : ""}`,
            });
            userParts.push({ type: "image_url", image_url: { url: imageDataUrl } });
          } else {
            userParts.push({
              type: "text",
              text: `Meal description: "${text}"${context ? `\nExtra context: ${context}` : ""}\nEstimate calories, macros, and break it into items.`,
            });
          }

          const body = {
            model: "google/gemini-2.5-flash",
            max_tokens: 900,
            temperature: 0.4,
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              { role: "user", content: userParts },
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
            // Try Groq fallback before giving up.
            const groqResult = await tryGroqFood(body, !!imageDataUrl);
            if (groqResult) {
              return new Response(JSON.stringify({ result: groqResult, fallback: false, provider: "groq" }), {
                status: 200,
                headers: { "Content-Type": "application/json", ...CORS },
              });
            }
            return new Response(JSON.stringify({ result: FALLBACK, fallback: true }), {
              status: 200,
              headers: { "Content-Type": "application/json", ...CORS },
            });
          }

          // If Lovable AI is rate-limited / out of credits / errored, escalate the chain.
          if (aiRes.status === 429 || aiRes.status === 402 || !aiRes.ok) {
            const chained = await tryChainFood(body, !!imageDataUrl);
            if (chained) {
              return new Response(JSON.stringify({ result: chained.result, fallback: false, provider: chained.provider }), {
                status: 200,
                headers: { "Content-Type": "application/json", ...CORS },
              });
            }
          }

          if (aiRes.status === 429) {
            return new Response(
              JSON.stringify({ error: "Coach offline. Try again later.", rateLimited: true }),
              { status: 429, headers: { "Content-Type": "application/json", ...CORS } }
            );
          }
          if (aiRes.status === 402) {
            return new Response(
              JSON.stringify({ error: "Coach offline. Try again later.", paymentRequired: true }),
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

          const result = parseFoodToolResult(data);
          return new Response(JSON.stringify({ result: result ?? FALLBACK, fallback: !result }), {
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

// ---- Helpers ----

type FoodResult = {
  name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  items: Array<{ name: string; portion: string; calories: number }>;
  confidence: "high" | "medium" | "low";
  clarifying_question: string;
  notes: string;
};

function parseFoodToolResult(
  data: {
    choices?: Array<{
      message?: {
        tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
        content?: string;
      };
    }>;
  } | null
): FoodResult | null {
  const choice = data?.choices?.[0]?.message;
  const toolCall = choice?.tool_calls?.find(
    (tc) => tc.function?.name === "emit_nutrition_estimate"
  );
  if (toolCall?.function?.arguments) {
    try {
      const parsedResult = JSON.parse(toolCall.function.arguments);
      if (!["high", "medium", "low"].includes(parsedResult.confidence)) {
        parsedResult.confidence = "medium";
      }
      if (typeof parsedResult.clarifying_question !== "string") {
        parsedResult.clarifying_question = "";
      }
      if (parsedResult.confidence !== "low") {
        parsedResult.clarifying_question = "";
      }
      return parsedResult as FoodResult;
    } catch (e) {
      console.error("[analyze-food] parse error", e);
    }
  }
  // Sometimes a model returns plain JSON in content instead of a tool call.
  if (choice?.content) {
    try {
      const m = choice.content.match(/\{[\s\S]*\}/);
      if (m) {
        const parsed = JSON.parse(m[0]);
        if (!["high", "medium", "low"].includes(parsed.confidence)) parsed.confidence = "medium";
        if (typeof parsed.clarifying_question !== "string") parsed.clarifying_question = "";
        if (parsed.confidence !== "low") parsed.clarifying_question = "";
        return parsed as FoodResult;
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

async function tryGroqFood(
  body: Record<string, unknown>,
  isImageOnly: boolean
): Promise<FoodResult | null> {
  if (!groqEnabled()) return null;
  const groqData = await groqChat(body as Parameters<typeof groqChat>[0]);
  const result = parseFoodToolResult(groqData);
  if (!result) return null;
  if (isImageOnly && result.confidence === "high") {
    result.confidence = "medium";
  }
  return result;
}

// Escalate Groq → Ollama → Claude for food analysis.
async function tryChainFood(
  body: Record<string, unknown>,
  isImageOnly: boolean
): Promise<{ result: FoodResult; provider: "groq" | "ollama" | "claude" } | null> {
  void ollamaEnabled;
  void claudeEnabled;
  const chained = await chainChat(body as Parameters<typeof groqChat>[0]);
  if (!chained) return null;
  const result = parseFoodToolResult(chained.data);
  if (!result) return null;
  if (isImageOnly && result.confidence === "high") {
    result.confidence = "medium";
  }
  return { result, provider: chained.provider };
}
