// Generates a shareable streak image as a Blob using <canvas>.
// Premium dark aesthetic that matches the IRONCLAD palette.

export type ShareCardData = {
  streak: number;
  bestStreak: number;
  mission?: string;
  name?: string;
};

export async function generateShareCardBlob(data: ShareCardData): Promise<Blob> {
  // 1080 x 1350 — Instagram-friendly portrait
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas not supported");

  // background — deep charcoal with ember radial
  ctx.fillStyle = "#0e0e11";
  ctx.fillRect(0, 0, W, H);

  const grad = ctx.createRadialGradient(W / 2, H * 0.25, 50, W / 2, H * 0.25, W * 0.9);
  grad.addColorStop(0, "rgba(255, 138, 60, 0.30)");
  grad.addColorStop(0.6, "rgba(255, 80, 30, 0.05)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // subtle scanlines
  ctx.globalAlpha = 0.04;
  ctx.fillStyle = "#ffffff";
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
  ctx.globalAlpha = 1;

  // top label — "IRONCLAD"
  ctx.fillStyle = "#ff8a3c";
  ctx.font = "600 28px 'Space Grotesk', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.letterSpacing = "8px";
  ctx.fillText("IRONCLAD · OPERATOR REPORT", W / 2, 130);

  // big streak number
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 360px 'Space Grotesk', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(data.streak), W / 2, 600);

  // "DAYS"
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.font = "600 36px 'Space Grotesk', system-ui, sans-serif";
  ctx.fillText("DAYS · NO EXCUSES", W / 2, 680);

  // divider line
  ctx.strokeStyle = "rgba(255, 138, 60, 0.6)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 80, 730);
  ctx.lineTo(W / 2 + 80, 730);
  ctx.stroke();

  // mission (truncate)
  if (data.mission && data.mission.trim()) {
    const mission = data.mission.length > 90 ? data.mission.slice(0, 87) + "…" : data.mission;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = "italic 400 38px Georgia, serif";
    wrapText(ctx, `"${mission}"`, W / 2, 830, W - 200, 56);
  }

  // bottom stats row
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = "500 28px 'JetBrains Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText(
    `BEST ${data.bestStreak}D   ·   ${(data.name || "OPERATOR").toUpperCase()}`,
    W / 2,
    H - 220
  );

  // tagline
  ctx.fillStyle = "#ff8a3c";
  ctx.font = "700 56px 'Space Grotesk', system-ui, sans-serif";
  ctx.fillText("No one's coming.", W / 2, H - 130);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("It was always you.", W / 2, H - 60);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("toBlob failed"))),
      "image/png",
      0.95
    );
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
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

export async function shareStreakCard(data: ShareCardData): Promise<"shared" | "downloaded"> {
  const blob = await generateShareCardBlob(data);
  const file = new File([blob], `ironclad-day-${data.streak}.png`, { type: "image/png" });

  // Try Web Share API with files first
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({
        files: [file],
        title: `Day ${data.streak} — IRONCLAD`,
        text: `${data.streak} days. No excuses.`,
      });
      return "shared";
    } catch {
      // user cancelled — treat as no-op, but still offer download fallback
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
