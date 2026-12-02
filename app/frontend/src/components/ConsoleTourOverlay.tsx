import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, X } from "lucide-react";

const TOUR_STORAGE_KEY = "gosti_console_tour_v1";

export interface TourPreferences {
  completedFirstVisit: boolean;
  hideOnNextVisit: boolean;
}

export function loadTourPreferences(): TourPreferences {
  try {
    const raw = window.localStorage.getItem(TOUR_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TourPreferences>;
      return {
        completedFirstVisit: Boolean(parsed.completedFirstVisit),
        hideOnNextVisit: Boolean(parsed.hideOnNextVisit),
      };
    }
  } catch {
    // Usar valores por defecto si localStorage no está disponible
  }
  return {
    completedFirstVisit: false,
    hideOnNextVisit: false,
  };
}

export function saveTourPreferences(prefs: TourPreferences): void {
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignorar errores de almacenamiento en navegador
  }
}

interface TourStep {
  target: "sidebar" | "topbar" | "bandejas" | "cola" | "expediente";
  titulo: string;
  descripcion: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    target: "sidebar",
    titulo: "Paso 1: Navegación de módulos",
    descripcion:
      "Cambia entre tu Agenda diaria, la vista por carriles (Cartera), las métricas ejecutivas (Resumen), la Guía de uso y tu Perfil.",
  },
  {
    target: "topbar",
    titulo: "Paso 2: Buscador global, corte y conexión",
    descripcion:
      "Encuentra cualquier contrato (CLI...) o unidad al instante, verifica la fecha de corte oficial y confirma que el servicio esté En línea.",
  },
  {
    target: "bandejas",
    titulo: "Paso 3: Bandejas excluyentes y filtros de turno",
    descripcion:
      "Separa tu operación en Por gestionar (Top 20%), Para luego y Protegidos (Escudo Anti-Fricción), y filtra por carril, canal, franja o alerta GPS.",
  },
  {
    target: "cola",
    titulo: "Paso 4: Cola priorizada y Semáforo de Contactabilidad",
    descripcion:
      "Ordena contratos por riesgo o fricción vial (Baja fricción para llamada, Alta fricción para WhatsApp corto). Navegable con clic o Tab + Enter.",
  },
  {
    target: "expediente",
    titulo: "Paso 5: Expediente activo en 3 pestañas",
    descripcion:
      "Revisa el speech copiable y registra tu gestión, abre el mapa histórico bajo demanda (7d/14d) en Actividad y Mapa, y consulta motivos y verificación en CRM.",
  },
];

interface SpotlightBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface PopoverCoords {
  top: number;
  left: number;
}

interface ConsoleTourOverlayProps {
  open: boolean;
  mandatory: boolean;
  initialHideOnNextVisit: boolean;
  onComplete: (hideOnNextVisit: boolean) => void;
  onDismiss: (hideOnNextVisit: boolean) => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function ConsoleTourOverlay({
  open,
  mandatory,
  initialHideOnNextVisit,
  onComplete,
  onDismiss,
}: ConsoleTourOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [hideOnNextVisit, setHideOnNextVisit] = useState(initialHideOnNextVisit);
  const [spotlight, setSpotlight] = useState<SpotlightBox | null>(null);
  const [popoverCoords, setPopoverCoords] = useState<PopoverCoords | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === TOUR_STEPS.length - 1;

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    setHideOnNextVisit(initialHideOnNextVisit);
  }, [open, initialHideOnNextVisit]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      primaryBtnRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(focusTimer);
  }, [open, stepIndex]);

  useEffect(() => {
    if (!open || mandatory) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onDismiss(hideOnNextVisit);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, mandatory, hideOnNextVisit, onDismiss]);

  useLayoutEffect(() => {
    if (!open) {
      setSpotlight(null);
      setPopoverCoords(null);
      return;
    }

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const targetEl = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);

    if (targetEl) {
      targetEl.scrollIntoView({
        block: window.innerWidth <= 720 ? "start" : "center",
        inline: "nearest",
        behavior: reducedMotion ? "auto" : "smooth",
      });
    }

    const measure = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const mobile = vw <= 720;
      setIsMobile(mobile);

      const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      if (!el) {
        setSpotlight(null);
        setPopoverCoords(null);
        return;
      }

      const rawRect = el.getBoundingClientRect();
      if (rawRect.width <= 0 || rawRect.height <= 0) {
        setSpotlight(null);
        setPopoverCoords(null);
        return;
      }

      const pad = 6;
      const top = clamp(rawRect.top - pad, 4, vh - 8);
      const left = clamp(rawRect.left - pad, 4, vw - 8);
      const right = clamp(rawRect.right + pad, left + 16, vw - 4);
      const bottom = clamp(rawRect.bottom + pad, top + 16, vh - 4);

      const box: SpotlightBox = {
        top,
        left,
        width: right - left,
        height: bottom - top,
      };
      setSpotlight(box);

      if (mobile) {
        setPopoverCoords(null);
        return;
      }

      const popW = Math.min(390, vw - 24);
      const popH = popoverRef.current?.offsetHeight || 270;
      const gap = 14;

      let popTop = 16;
      let popLeft = 16;

      if (step.target === "sidebar" && box.left + box.width + gap + popW <= vw - 12) {
        popLeft = box.left + box.width + gap;
        popTop = clamp(box.top + 12, 12, Math.max(12, vh - popH - 12));
      } else if (vh - (box.top + box.height) - gap >= popH + 12) {
        popTop = box.top + box.height + gap;
        popLeft = clamp(box.left, 12, Math.max(12, vw - popW - 12));
      } else if (box.top - gap >= popH + 12) {
        popTop = box.top - popH - gap;
        popLeft = clamp(box.left, 12, Math.max(12, vw - popW - 12));
      } else {
        popLeft = Math.max(12, vw - popW - 16);
        popTop = Math.max(12, vh - popH - 16);
      }

      setPopoverCoords({
        top: clamp(popTop, 12, Math.max(12, vh - popH - 12)),
        left: clamp(popLeft, 12, Math.max(12, vw - popW - 12)),
      });
    };

    measure();
    const settleTimer = window.setTimeout(measure, 260);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);

    let resizeObserver: ResizeObserver | null = null;
    if (targetEl && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(targetEl);
    }

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      resizeObserver?.disconnect();
    };
  }, [open, step.target]);

  if (!open) return null;

  const progressPct = ((stepIndex + 1) / TOUR_STEPS.length) * 100;

  return (
    <>
      <div
        className={`tour-backdrop ${spotlight ? "has-spotlight" : ""}`}
        aria-hidden="true"
      />

      {spotlight && (
        <div
          className="tour-spotlight"
          aria-hidden="true"
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
          }}
        />
      )}

      <div
        ref={popoverRef}
        className={`card tour-popover ${isMobile ? "is-mobile" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-step-title"
        aria-describedby="tour-step-desc"
        style={
          !isMobile && popoverCoords
            ? {
                top: popoverCoords.top,
                left: popoverCoords.left,
              }
            : undefined
        }
      >
        <div className="tour-header">
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <span className="badge badge-blue tabular-nums">
              <Compass size={12} aria-hidden="true" />
              Paso {stepIndex + 1} de {TOUR_STEPS.length}
            </span>
            {mandatory && (
              <span className="badge badge-warn">Recorrido inicial obligatorio</span>
            )}
          </div>

          {!mandatory && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              aria-label="Cerrar recorrido"
              onClick={() => onDismiss(hideOnNextVisit)}
              style={{ padding: 5, minHeight: 30 }}
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="tour-progress-bar" aria-hidden="true">
          <div className="tour-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="tour-gosti-row">
          <div
            className={`tour-gosti-avatar ${stepIndex % 2 === 1 ? "is-flipped" : ""}`}
            aria-hidden="true"
          >
            <img src="/gosti-hero.png" alt="" className="tour-gosti-img" />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 id="tour-step-title" style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 700 }}>
              {step.titulo}
            </h2>
            <p
              id="tour-step-desc"
              style={{
                margin: 0,
                fontSize: 13.5,
                lineHeight: 1.55,
                color: "var(--text-secondary)",
              }}
            >
              {step.descripcion}
            </p>
          </div>
        </div>

        <label className="tour-checkbox">
          <input
            type="checkbox"
            checked={hideOnNextVisit}
            onChange={(e) => setHideOnNextVisit(e.target.checked)}
          />
          <span>No volver a mostrar este recorrido en mi próxima visita</span>
        </label>

        <div className="tour-footer">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={isFirstStep}
            onClick={() => setStepIndex((idx) => Math.max(0, idx - 1))}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Anterior</span>
          </button>

          {isLastStep ? (
            <button
              ref={primaryBtnRef}
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onComplete(hideOnNextVisit)}
            >
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>Finalizar recorrido</span>
            </button>
          ) : (
            <button
              ref={primaryBtnRef}
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                setStepIndex((idx) => Math.min(TOUR_STEPS.length - 1, idx + 1))
              }
            >
              <span>Siguiente</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
