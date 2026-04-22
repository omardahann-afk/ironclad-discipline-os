type Props = {
  score: number;
  size?: number;
  stroke?: number;
  threshold?: number;
};

export function ScoreRing({ score, size = 220, stroke = 14, threshold = 75 }: Props) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, score));
  const offset = c - (pct / 100) * c;
  const passing = score >= threshold;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="oklch(0.85 0.18 60)" />
            <stop offset="100%" stopColor="oklch(0.65 0.22 35)" />
          </linearGradient>
          <linearGradient id="ringFail" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="oklch(0.7 0.012 270)" />
            <stop offset="100%" stopColor="oklch(0.5 0.012 270)" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="oklch(0.25 0.008 270)"
          strokeWidth={stroke}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={passing ? "url(#ringGrad)" : "url(#ringFail)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          fill="none"
          style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.2,0.8,0.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="text-stencil text-[10px] text-muted-foreground">Discipline</div>
        <div className="text-display text-6xl tabular-nums mt-1">{pct}</div>
        <div className="text-mono text-xs text-muted-foreground">/ 100</div>
        <div
          className={`mt-2 text-stencil text-[10px] ${passing ? "text-ember" : "text-muted-foreground"}`}
          style={{ color: passing ? "var(--color-ember)" : undefined }}
        >
          {passing ? "Streak Holds" : `Need ${threshold}`}
        </div>
      </div>
    </div>
  );
}
