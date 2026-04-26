// Server-only. Groq fallback for when Lovable AI Gateway is rate-limited (429)
// or out of credits (402). Free tier: console.groq.com.
//
// API is OpenAI-compatible: https://console.groq.com/docs/openai
//
// We expose a single `groqChat` helper that accepts an OpenAI-style payload
// and returns the parsed response (or null if Groq isn't configured / failed).

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

// Map Lovable AI model names → Groq equivalents.
// Groq doesn't host Gemini/GPT, so we route to llama-3.3-70b for quality
// or llama-3.1-8b-instant for speed.
function mapModel(model: string | undefined): string {
  if (!model) return "llama-3.3-70b-versatile";
  if (/flash-lite|nano|8b|mini/i.test(model)) return "llama-3.1-8b-instant";
  return "llama-3.3-70b-versatile";
}

export type GroqPayload = {
  model?: string;
  messages: Array<{ role: string; content: unknown }>;
  max_tokens?: number;
  temperature?: number;
  tools?: unknown;
  tool_choice?: unknown;
  response_format?: unknown;
  presence_penalty?: number;
  frequency_penalty?: number;
};

export type GroqResponse = {
  choices?: Array<{
    message?: {
      content?: string;
      tool_calls?: Array<{
        function?: { name?: string; arguments?: string };
      }>;
    };
  }>;
};

export function groqEnabled(): boolean {
  return !!process.env.GROQ_API_KEY;
}

export async function groqChat(payload: GroqPayload): Promise<GroqResponse | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;

  // Strip image_url message parts — Groq llama models are text-only.
  // (Vision support exists on a separate model; we keep the fallback simple.)
  const messages = payload.messages.map((m) => {
    if (Array.isArray(m.content)) {
      const textParts = m.content
        .filter((p: unknown) => typeof p === "object" && p !== null && (p as { type?: string }).type === "text")
        .map((p: unknown) => (p as { text?: string }).text || "")
        .join("\n");
      return { role: m.role, content: textParts || "[image omitted in fallback]" };
    }
    return m;
  });

  const body: Record<string, unknown> = {
    model: mapModel(payload.model),
    messages,
    max_tokens: payload.max_tokens ?? 512,
    temperature: payload.temperature ?? 0.7,
  };
  if (payload.tools) body.tools = payload.tools;
  if (payload.tool_choice) body.tool_choice = payload.tool_choice;
  if (payload.response_format) body.response_format = payload.response_format;
  if (payload.presence_penalty != null) body.presence_penalty = payload.presence_penalty;
  if (payload.frequency_penalty != null) body.frequency_penalty = payload.frequency_penalty;

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30000);
    let res: Response;
    try {
      res = await fetch(GROQ_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(t);
    }
    if (!res.ok) {
      const errTxt = await res.text().catch(() => "");
      console.error("Groq fallback error", res.status, errTxt.slice(0, 200));
      return null;
    }
    return (await res.json()) as GroqResponse;
  } catch (e) {
    console.error("Groq fallback fetch failed", e);
    return null;
  }
}
