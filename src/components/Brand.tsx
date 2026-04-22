import logoUrl from "../assets/ironclad-logo.png";

export function BrandMark({ size = 28, showWordmark = true }: { size?: number; showWordmark?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <img
        src={logoUrl}
        alt="IRONCLAD"
        width={size}
        height={size}
        className="object-contain shrink-0"
        style={{
          filter: "drop-shadow(0 0 6px oklch(0.72 0.20 55 / 0.45))",
        }}
      />
      {showWordmark && <span className="text-stencil text-sm">IRONCLAD</span>}
    </div>
  );
}
