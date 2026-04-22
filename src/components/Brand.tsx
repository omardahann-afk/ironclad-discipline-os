export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none">
        <defs>
          <linearGradient id="bm" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="oklch(0.95 0.005 270)" />
            <stop offset="100%" stopColor="oklch(0.6 0.012 270)" />
          </linearGradient>
        </defs>
        <path
          d="M16 2 L28 8 V20 L16 30 L4 20 V8 Z"
          stroke="url(#bm)"
          strokeWidth={2}
          fill="oklch(0.18 0.008 270)"
        />
        <path d="M16 9 V23" stroke="url(#bm)" strokeWidth={2} strokeLinecap="round" />
        <path d="M11 14 H21" stroke="oklch(0.72 0.20 55)" strokeWidth={2} strokeLinecap="round" />
      </svg>
      <span className="text-stencil text-sm">IRONCLAD</span>
    </div>
  );
}
