import { useEffect, useId, useRef, useState } from "react";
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
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <span
      ref={wrapRef}
      className={`info-tip-wrap ${open ? "is-open" : ""}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!wrapRef.current?.contains(e.relatedTarget as Node | null)) {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className="info-tip-btn"
        aria-label={title ? `Información: ${title}` : "Más información"}
        aria-expanded={open}
        aria-describedby={open ? tipId : undefined}
        onClick={() => setOpen((curr) => !curr)}
      >
        <Info size={13} aria-hidden="true" />
      </button>
      <span id={tipId} className={`info-tip-card info-tip-${align}`} role="tooltip">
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
