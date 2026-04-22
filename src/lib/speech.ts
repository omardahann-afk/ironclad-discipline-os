// Web Speech API wrapper for IRONCLAD voice coaching.
// No external API needed — works on iOS Safari, Chrome, Firefox.
// Picks the best available masculine voice and queues short coaching cues.

let cachedVoice: SpeechSynthesisVoice | null = null;
let voicesLoaded = false;

const MASCULINE_HINTS = [
  "daniel", // iOS UK male, deep
  "alex", // macOS deep male
  "fred",
  "aaron",
  "arthur",
  "oliver",
  "thomas",
  "google uk english male",
  "google us english",
  "microsoft guy",
  "microsoft david",
  "microsoft mark",
  "rishi",
  "male",
];

function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const all = window.speechSynthesis.getVoices();
  if (!all.length) return null;

  // English voices only
  const english = all.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = english.length ? english : all;

  // Score voices: explicit masculine hints first, then quality (local > network).
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const v of pool) {
    const name = v.name.toLowerCase();
    let score = 0;
    for (let i = 0; i < MASCULINE_HINTS.length; i++) {
      if (name.includes(MASCULINE_HINTS[i])) {
        score += 100 - i; // earlier hints rank higher
        break;
      }
    }
    if (v.localService) score += 5;
    if (v.lang.toLowerCase() === "en-gb") score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

export function ensureVoices(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    if (voicesLoaded) {
      resolve();
      return;
    }
    const tryLoad = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length) {
        cachedVoice = pickVoice();
        voicesLoaded = true;
        resolve();
      }
    };
    tryLoad();
    if (!voicesLoaded) {
      window.speechSynthesis.onvoiceschanged = () => {
        tryLoad();
      };
      // Fallback timeout — some browsers never fire the event.
      setTimeout(() => {
        if (!voicesLoaded) {
          cachedVoice = pickVoice();
          voicesLoaded = true;
          resolve();
        }
      }, 800);
    }
  });
}

export type SpeakOptions = {
  rate?: number; // 0.5–2
  pitch?: number; // 0–2
  volume?: number; // 0–1
  interrupt?: boolean; // cancel queue first
};

let lastSpoken: string = "";

export function speak(text: string, opts: SpeakOptions = {}) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const trimmed = text.trim();
  if (!trimmed) return;
  const synth = window.speechSynthesis;
  if (opts.interrupt) synth.cancel();
  const u = new SpeechSynthesisUtterance(trimmed);
  if (cachedVoice) u.voice = cachedVoice;
  // IRONCLAD voice character: slightly slower, slightly lower than default.
  u.rate = opts.rate ?? 0.95;
  u.pitch = opts.pitch ?? 0.85;
  u.volume = opts.volume ?? 1;
  u.lang = cachedVoice?.lang || "en-US";
  lastSpoken = trimmed;
  synth.speak(u);
}

export function stopSpeaking() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
}

export function replayLast(opts: SpeakOptions = {}) {
  if (lastSpoken) speak(lastSpoken, { ...opts, interrupt: true });
}

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}
