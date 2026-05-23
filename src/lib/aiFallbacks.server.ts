// Server-only. Unified AI provider chain:
//   1. Groq (fast/cheap base) — llama-3.x via OpenAI-compatible API
//   2. Ollama Cloud (Turbo) — also OpenAI-compatible
//   3. Claude (Anthropic) — escalation for hard problems Groq/Ollama can't solve,
//      or when both base providers fail.
//
// All helpers return an OpenAI-shaped response (or null) so callers can use a
// single parsing path.

import { groqChat, groqEnabled, type GroqPayload, type GroqResponse } from "./groqFallback.server";

const OLLAMA_URL = "https://ollama.com/v1/chat/completions";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";

function mapOllamaModel(model: string | undefined): string {
  if (!model) return "gpt-oss:120b";
  if (/flash-lite|nano|8b|mini/i.test(model)) return "gpt-oss:20b";
  return "gpt-oss:120b";
}

function mapClaudeModel(model: string | undefined): string {
  if (!model) return "claude-sonnet-4-5";
  if (/flash-lite|nano|8b|mini/i.test(model)) return "claude-haiku-4-5";
  if (/pro|gpt-5\b|opus/i.test(model)) return "claude-opus-4-5";
  return "claude-sonnet-4-5";
}

function flattenTextOnly(messages: GroqPayload["messages"]) {
  return messages.map((m) => {
    if (Array.isArray(m.content)) {
      const text = m.content
        .filter((p: unknown) => typeof p === "object" && p !== null && (p as { type?: string }).type === "text")
        .map((p: unknown) => (p as { text?: string }).text || "")
        .join("\n");
      return { role: m.role, content: text || "[image omitted]" };
    }
    return m;
  });
}

export function ollamaEnabled(): boolean {
  return !!process.env.OLLAMA_API_KEY;
}

export async function ollamaChat(payload: GroqPayload): Promise<GroqResponse | null> {
  const key = process.env.OLLAMA_API_KEY;
  if (!key) return null;

  const body: Record<string, unknown> = {
    model: mapOllamaModel(payload.model),
    messages: flattenTextOnly(payload.messages),
    max_tokens: payload.max_tokens ?? 512,
    temperature: payload.temperature ?? 0.7,
  };
  if (payload.tools) body.tools = payload.tools;
  if (payload.tool_choice) body.tool_choice = payload.tool_choice;
  if (payload.response_format) body.response_format = payload.response_format;

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30000);
    let res: Response;
    try {
      res = await fetch(OLLAMA_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(t);
    }
    if (!res.ok) {
      console.error("Ollama fallback error", res.status, (await res.text().catch(() => "")).slice(0, 200));
      return null;
    }
    return (await res.json()) as GroqResponse;
  } catch (e) {
    console.error("Ollama fetch failed", e);
    return null;
  }
}

export function claudeEnabled(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

// Calls Claude and returns a Groq/OpenAI-shaped response for uniform parsing.
export async function claudeChat(payload: GroqPayload): Promise<GroqResponse | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;

  const msgs = flattenTextOnly(payload.messages);
  const system = msgs
    .filter((m) => m.role === "system")
    .map((m) => (typeof m.content === "string" ? m.content : ""))
    .join("\n");
  const messages = msgs
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: typeof m.content === "string" ? m.content : String(m.content ?? ""),
    }));

  const body: Record<string, unknown> = {
    model: mapClaudeModel(payload.model),
    max_tokens: payload.max_tokens ?? 1024,
    temperature: payload.temperature ?? 0.7,
    messages,
  };
  if (system) body.system = system;

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 45000);
    let res: Response;
    try {
      res = await fetch(ANTHROPIC_URL, {
        method: "POST",
        headers: {
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(t);
    }
    if (!res.ok) {
      console.error("Claude error", res.status, (await res.text().catch(() => "")).slice(0, 200));
      return null;
    }
    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const text =
      data.content
        ?.filter((c) => c.type === "text")
        .map((c) => c.text || "")
        .join("\n") ?? "";
    return { choices: [{ message: { content: text } }] };
  } catch (e) {
    console.error("Claude fetch failed", e);
    return null;
  }
}

// Try Groq → Ollama → Claude (escalation). Returns first non-empty response.
// Set `forceClaude` to skip base providers (use when the task is known-hard:
// long-form reasoning, nuanced coaching, vision, etc.).
export async function chainChat(
  payload: GroqPayload,
  opts: { forceClaude?: boolean } = {}
): Promise<{ data: GroqResponse; provider: "groq" | "ollama" | "claude" } | null> {
  if (!opts.forceClaude) {
    if (groqEnabled()) {
      const d = await groqChat(payload);
      if (d?.choices?.[0]?.message?.content?.trim() || d?.choices?.[0]?.message?.tool_calls?.length) {
        return { data: d, provider: "groq" };
      }
    }
    if (ollamaEnabled()) {
      const d = await ollamaChat(payload);
      if (d?.choices?.[0]?.message?.content?.trim() || d?.choices?.[0]?.message?.tool_calls?.length) {
        return { data: d, provider: "ollama" };
      }
    }
  }
  if (claudeEnabled()) {
    const d = await claudeChat(payload);
    if (d?.choices?.[0]?.message?.content?.trim()) {
      return { data: d, provider: "claude" };
    }
  }
  return null;
}
