import avatarUrl from "../assets/ironclad-avatar.png";

export function CoachAvatar({ size = 32 }: { size?: number }) {
  return (
    <div
      className="rounded-full overflow-hidden shrink-0 relative"
      style={{
        width: size,
        height: size,
        boxShadow:
          "0 0 0 1px oklch(0.55 0.18 30 / 0.5), 0 0 12px oklch(0.72 0.20 55 / 0.55)",
        background: "oklch(0.13 0.005 270)",
      }}
    >
      <img
        src={avatarUrl}
        alt="IRONCLAD Coach"
        width={size}
        height={size}
        className="object-cover w-full h-full"
        style={{ objectPosition: "center 20%" }}
      />
    </div>
  );
}
