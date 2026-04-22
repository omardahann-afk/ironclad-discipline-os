// Generates premium IRONCLAD share cards as PNG blobs using <canvas>.
// Designed for Instagram Story / TikTok screenshot share — 1080x1920.
// Dark/ember branded, single huge headline, one hard line.

export type ShareKind = "streak" | "threshold" | "high_score";

export type ShareCardData = {
  kind?: ShareKind; // defaults to "streak" for backward compat
  streak: number;
  bestStreak: number;
  score?: number;
  threshold?: number;
  mission?: string;
  name?: string;
};

// Story / TikTok native: 1080 x 1920 (9:16). Safe zone is the middle ~70%
// so the headline survives platform UI overlays.
const W = 1080;
const H = 1920;

export async function generateShareCardBlob(data: ShareCardData): Promise<Blob> {
  const kind: ShareKind = data.kind ?? "streak";
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");

  // ---- Background: deep charcoal + ember radial bloom + scanlines ----
  ctx.fillStyle = "#0a0a0d";
  ctx.fillRect(0, 0, W, H);

  // Radial ember bloom — sits behind the headline for premium feel.
  const bloom = ctx.createRadialGradient(W / 2, H * 0.42, 60, W / 2, H * 0.42, W * 1.1);
  bloom.addColorStop(0, "rgba(255, 138, 60, 0.42)");
  bloom.addColorStop(0.45, "rgba(220, 70, 30, 0.10)");
  bloom.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, W, H);

  // Bottom dark vignette for legibility of footer copy.
  const vignette = ctx.createLinearGradient(0, H * 0.55, 0, H);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.65)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  // Subtle scanlines (CRT/recon texture).
  ctx.globalAlpha = 0.035;
  ctx.fillStyle = "#ffffff";
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
  ctx.globalAlpha = 1;

  // Corner crosshair marks — military / op-report feel.
  drawCorners(ctx);

  // ---- Top stencil banner ----
  ctx.fillStyle = "#ff8a3c";
  ctx.font = "700 30px 'Space Grotesk', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("IRONCLAD · OPERATOR LOG", W / 2, 170);

  // Tiny date stamp under banner
  const stamp = new Date().toISOString().slice(0, 10);
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.font = "500 22px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillText(stamp, W / 2, 210);

  // ---- Headline content (kind-specific) ----
  // We pick: kicker (small stencil), big number, label under number, hard line.
  const content = composeContent(kind, data);

  // Kicker — small ember stencil
  ctx.fillStyle = "#ff8a3c";
  ctx.font = "700 36px 'Space Grotesk', system-ui, sans-serif";
  ctx.fillText(content.kicker, W / 2, 380);

  // Huge number — the hero
  ctx.fillStyle = "#ffffff";
  // Drop a soft ember glow under the number for premium feel.
  ctx.save();
  ctx.shadowColor = "rgba(255, 138, 60, 0.55)";
  ctx.shadowBlur = 60;
  ctx.font = "800 460px 'Space Grotesk', system-ui, sans-serif";
  ctx.fillText(content.bigNumber, W / 2, 820);
  ctx.restore();

  // Sublabel under number (e.g. "DAYS LOCKED", "/ 100", "DAY SECURED")
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.font = "700 44px 'Space Grotesk', system-ui, sans-serif";
  ctx.fillText(content.subLabel, W / 2, 920);

  // Divider
  ctx.strokeStyle = "rgba(255, 138, 60, 0.65)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 100, 990);
  ctx.lineTo(W / 2 + 100, 990);
  ctx.stroke();

  // Hard line — single sentence, the punch
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 78px 'Space Grotesk', system-ui, sans-serif";
  wrapText(ctx, content.hardLine, W / 2, 1110, W - 180, 92);

  // Mission (optional, italic, light) — story support
  if (data.mission && data.mission.trim()) {
    const mission = data.mission.length > 80 ? data.mission.slice(0, 77) + "…" : data.mission;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = "italic 400 36px Georgia, serif";
    wrapText(ctx, `"${mission}"`, W / 2, 1430, W - 240, 50);
  }

  // ---- Footer: identity + tagline ----
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = "600 28px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillText(
    `${(data.name || "OPERATOR").toUpperCase()}   ·   BEST ${data.bestStreak}D`,
    W / 2,
    H - 220,
  );

  // Final tag — two lines, ember + white
  ctx.fillStyle = "#ff8a3c";
  ctx.font = "800 64px 'Space Grotesk', system-ui, sans-serif";
  ctx.fillText("No one's coming.", W / 2, H - 140);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("It was always you.", W / 2, H - 70);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      "image/png",
      0.95,
    );
  });
}

function composeContent(
  kind: ShareKind,
  d: ShareCardData,
): { kicker: string; bigNumber: string; subLabel: string; hardLine: string } {
  if (kind === "high_score") {
    return {
      kicker: "DAY COMPLETE",
      bigNumber: String(d.score ?? 0),
      subLabel: "/ 100  ·  EXECUTED",
      hardLine: "Top-tier day. No excuses needed.",
    };
  }
  if (kind === "threshold") {
    return {
      kicker: "THRESHOLD CLEARED",
      bigNumber: String(d.score ?? 0),
      subLabel: `OVER THE LINE  ·  ${d.threshold ?? 75} REQ`,
      hardLine: "The line held. Stack another.",
    };
  }
  // streak (default)
  return {
    kicker: "STREAK LOCKED",
    bigNumber: String(d.streak),
    subLabel: d.streak === 1 ? "DAY · UNBROKEN" : "DAYS · UNBROKEN",
    hardLine: streakHardLine(d.streak),
  };
}

function streakHardLine(streak: number): string {
  if (streak >= 100) return "Triple digits. Different species.";
  if (streak >= 30) return "Thirty days. Identity, not effort.";
  if (streak >= 14) return "Two weeks clean. Hold the line.";
  if (streak >= 7) return "A week unbroken. This is who you are now.";
  if (streak >= 3) return "Momentum is a weapon. Use it.";
  return "Day one is the only hard one.";
}

function drawCorners(ctx: CanvasRenderingContext2D) {
  const len = 60;
  const inset = 60;
  ctx.strokeStyle = "rgba(255, 138, 60, 0.55)";
  ctx.lineWidth = 4;
  // top-left
  ctx.beginPath();
  ctx.moveTo(inset, inset + len);
  ctx.lineTo(inset, inset);
  ctx.lineTo(inset + len, inset);
  ctx.stroke();
  // top-right
  ctx.beginPath();
  ctx.moveTo(W - inset - len, inset);
  ctx.lineTo(W - inset, inset);
  ctx.lineTo(W - inset, inset + len);
  ctx.stroke();
  // bottom-left
  ctx.beginPath();
  ctx.moveTo(inset, H - inset - len);
  ctx.lineTo(inset, H - inset);
  ctx.lineTo(inset + len, H - inset);
  ctx.stroke();
  // bottom-right
  ctx.beginPath();
  ctx.moveTo(W - inset - len, H - inset);
  ctx.lineTo(W - inset, H - inset);
  ctx.lineTo(W - inset, H - inset - len);
  ctx.stroke();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(" ");
  let line = "";
  let cursorY = y;
  for (let i = 0; i < words.length; i++) {
    const testLine = line + words[i] + " ";
    if (ctx.measureText(testLine).width > maxWidth && i > 0) {
      ctx.fillText(line.trim(), x, cursorY);
      line = words[i] + " ";
      cursorY += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), x, cursorY);
}

export async function shareStreakCard(
  data: ShareCardData,
): Promise<"shared" | "downloaded"> {
  const blob = await generateShareCardBlob(data);
  const baseName =
    data.kind === "high_score"
      ? `ironclad-day-${data.score ?? 0}.png`
      : data.kind === "threshold"
        ? `ironclad-threshold-${data.score ?? 0}.png`
        : `ironclad-streak-${data.streak}.png`;
  const file = new File([blob], baseName, { type: "image/png" });

  // Try Web Share API with files first (mobile native share sheet).
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title:
          data.kind === "high_score"
            ? `Score ${data.score} — IRONCLAD`
            : data.kind === "threshold"
              ? `Threshold cleared — IRONCLAD`
              : `Day ${data.streak} — IRONCLAD`,
        text:
          data.kind === "streak" || !data.kind
            ? `${data.streak} days. No excuses.`
            : `IRONCLAD. Day executed.`,
      });
      return "shared";
    } catch {
      // user cancelled — fall through to download
    }
  }

  // Fallback: download the PNG
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
