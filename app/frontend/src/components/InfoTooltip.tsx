import { Info } from "lucide-react";

interface InfoTooltipProps {
  text: string;
  title?: string;
  align?: "left" | "center" | "right";
}

export function InfoTooltip({
  text,
  title,
  align = "center",
}: InfoTooltipProps) {
  return (
    <span className="info-tip-wrap">
      <button
        type="button"
        className="info-tip-btn"
        aria-label={title ? `Información: ${title}` : "Más información"}
      >
        <Info size={13} />
      </button>
      <span className={`info-tip-card info-tip-${align}`} role="tooltip">
        {title && (
          <strong style={{ display: "block", marginBottom: 3, color: "#FFFFFF" }}>
            {title}
          </strong>
        )}
        <span>{text}</span>
      </span>
    </span>
  );
}
