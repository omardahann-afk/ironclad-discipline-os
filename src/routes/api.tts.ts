// ElevenLabs TTS proxy. Server-only. Returns raw MP3 bytes.
// Voice ID is locked to the IRONCLAD coach voice.

import { createFileRoute } from "@tanstack/react-router";

const VOICE_ID = "sB7vwSCyX0tQmU24cW2C";
const MODEL_ID = "eleven_turbo_v2_5"; // low-latency for live coaching

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export const Route = createFileRoute("/api/tts")({
  server: {
    handlers: {
      OPTIONS: async () =>
        new Response(null, { status: 204, headers: corsHeaders }),
      POST: async ({ request }) => {
        try {
          const apiKey = process.env.ELEVENLABS_API_KEY;
          if (!apiKey) {
            return new Response(
              JSON.stringify({ error: "ELEVENLABS_API_KEY not configured" }),
              {
                status: 500,
                headers: { "Content-Type": "application/json", ...corsHeaders },
              },
            );
          }

          const body = (await request.json()) as {
            text?: string;
            stability?: number;
            similarity_boost?: number;
            style?: number;
            speed?: number;
          };

          const text = (body.text || "").trim();
          if (!text) {
            return new Response(JSON.stringify({ error: "text required" }), {
              status: 400,
              headers: { "Content-Type": "application/json", ...corsHeaders },
            });
          }
          if (text.length > 600) {
            return new Response(JSON.stringify({ error: "text too long" }), {
              status: 400,
              headers: { "Content-Type": "application/json", ...corsHeaders },
            });
          }

          const ttsRes = await fetch(
            `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_128`,
            {
              method: "POST",
              headers: {
                "xi-api-key": apiKey,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                text,
                model_id: MODEL_ID,
                voice_settings: {
                  // Calm, controlled, slightly lower & slower than default.
                  stability: body.stability ?? 0.55,
                  similarity_boost: body.similarity_boost ?? 0.8,
                  style: body.style ?? 0.35,
                  use_speaker_boost: true,
                  speed: body.speed ?? 0.88,
                },
              }),
            },
          );

          if (!ttsRes.ok) {
            const errText = await ttsRes.text();
            return new Response(
              JSON.stringify({ error: errText || `TTS failed ${ttsRes.status}` }),
              {
                status: ttsRes.status,
                headers: { "Content-Type": "application/json", ...corsHeaders },
              },
            );
          }

          const audio = await ttsRes.arrayBuffer();
          return new Response(audio, {
            status: 200,
            headers: {
              "Content-Type": "audio/mpeg",
              "Cache-Control": "no-store",
              ...corsHeaders,
            },
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : "unknown error";
          return new Response(JSON.stringify({ error: msg }), {
            status: 500,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }
      },
    },
  },
});
