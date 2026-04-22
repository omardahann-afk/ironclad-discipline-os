// IRONCLAD voice engine.
// Primary: ElevenLabs (premium voice via /api/tts).
// Fallback: Web Speech API for offline / unsupported browsers.

let cachedVoice: SpeechSynthesisVoice | null = null;
let voicesLoaded = false;

// Audio playback state for ElevenLabs
let currentAudio: HTMLAudioElement | null = null;
let audioContextUnlocked = false;
let useElevenLabs = true; // can flip to false on repeated failures
let elevenFailures = 0;

const MASCULINE_HINTS = [
  "daniel",
  "alex",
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
  const english = all.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const pool = english.length ? english : all;

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const v of pool) {
    const name = v.name.toLowerCase();
    let score = 0;
    for (let i = 0; i < MASCULINE_HINTS.length; i++) {
      if (name.includes(MASCULINE_HINTS[i])) {
        score += 100 - i;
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
      window.speechSynthesis.onvoiceschanged = () => tryLoad();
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
  rate?: number;
  pitch?: number;
  volume?: number;
  interrupt?: boolean;
};

let lastSpoken: string = "";

// iOS requires audio playback inside a user gesture.
// Call this on START button to unlock subsequent autoplay.
export function unlockAudio() {
  if (typeof window === "undefined") return;
  if (audioContextUnlocked) return;
  try {
    // Silent ping via WebSpeech (cheap, always works to unlock the audio context).
    if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0.01;
      window.speechSynthesis.speak(u);
    }
    // Also pre-create an Audio element to warm autoplay.
    const a = new Audio();
    a.muted = true;
    a.play().catch(() => {});
    audioContextUnlocked = true;
  } catch {
    // ignore
  }
}

function speakWebSpeech(text: string, opts: SpeakOptions) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const synth = window.speechSynthesis;
  if (opts.interrupt) synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (cachedVoice) u.voice = cachedVoice;
  u.rate = opts.rate ?? 0.9;
  u.pitch = opts.pitch ?? 0.85;
  u.volume = opts.volume ?? 1;
  u.lang = cachedVoice?.lang || "en-US";
  synth.speak(u);
}

async function speakElevenLabs(text: string, opts: SpeakOptions): Promise<boolean> {
  try {
    if (opts.interrupt && currentAudio) {
      currentAudio.pause();
      currentAudio.src = "";
      currentAudio = null;
    }
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) {
      elevenFailures++;
      if (elevenFailures >= 2) useElevenLabs = false;
      return false;
    }
    elevenFailures = 0;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.volume = opts.volume ?? 1;
    currentAudio = audio;
    audio.onended = () => {
      URL.revokeObjectURL(url);
      if (currentAudio === audio) currentAudio = null;
    };
    await audio.play();
    return true;
  } catch {
    elevenFailures++;
    if (elevenFailures >= 2) useElevenLabs = false;
    return false;
  }
}

export function speak(text: string, opts: SpeakOptions = {}) {
  if (typeof window === "undefined") return;
  const trimmed = text.trim();
  if (!trimmed) return;
  lastSpoken = trimmed;

  if (useElevenLabs) {
    speakElevenLabs(trimmed, opts).then((ok) => {
      if (!ok) speakWebSpeech(trimmed, opts);
    });
  } else {
    speakWebSpeech(trimmed, opts);
  }
}

export function stopSpeaking() {
  if (typeof window === "undefined") return;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = "";
    currentAudio = null;
  }
}

export function replayLast(opts: SpeakOptions = {}) {
  if (lastSpoken) speak(lastSpoken, { ...opts, interrupt: true });
}

export function isSpeechSupported(): boolean {
  if (typeof window === "undefined") return false;
  // ElevenLabs path works in any modern browser; fallback works where speechSynthesis exists.
  return true;
}

export function isPremiumVoiceActive(): boolean {
  return useElevenLabs;
}
