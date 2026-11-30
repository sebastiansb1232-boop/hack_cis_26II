interface GostiLogoProps {
  variant?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  showDescriptor?: boolean;
}

export function GostiLogo({
  variant = "light",
  size = "md",
  showDescriptor = false,
}: GostiLogoProps) {
  const iconSize = size === "lg" ? 56 : size === "sm" ? 36 : 44;
  const titleSize = size === "lg" ? 26 : size === "sm" ? 18 : 21;
  const textColor = variant === "dark" ? "#FFFFFF" : "#0F172A";
  const subColor = variant === "dark" ? "#94A3B8" : "#475569";

  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <img
        src="/gosti-mascot.svg"
        alt="Gosti"
        width={iconSize}
        height={iconSize}
        style={{
          width: iconSize,
          height: iconSize,
          objectFit: "contain",
          display: "block",
          flexShrink: 0,
        }}
      />
      <div style={{ display: "flex", flexDirection: "column", lineHeight: 1.15 }}>
        <span
          style={{
            fontSize: titleSize,
            fontWeight: 700,
            letterSpacing: "-0.02em",
            color: textColor,
          }}
        >
          Gosti
        </span>
        {showDescriptor && (
          <span style={{ fontSize: 11, color: subColor, fontWeight: 500 }}>
            Inteligencia preventiva
          </span>
        )}
      </div>
    </div>
  );
}
