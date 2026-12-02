import { AlertCircle, Award, Loader2, Shield } from "lucide-react";
import type { ResumenModelo } from "../types/api";
import { CARRIL_META, formatMetricRatio } from "../utils/formatters";
import { InfoTooltip } from "./InfoTooltip";

interface ResumenViewProps {
  resumen: ResumenModelo | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

function formatCount(value: number | null | undefined, nullText = "Sin dato"): string {
  if (value === null || value === undefined) return nullText;
  return String(value);
}

function formatUplift(value: number | null | undefined): string {
  if (value === null || value === undefined) return "Pendiente de ingesta GPS";
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)} pp`;
}

const LANE_VISUALS = [
  { key: "SALUD_ACTIVO", color: "var(--kpi-red)", dotClass: "lane-salud" },
  { key: "ESTRES_FLUJO", color: "var(--kpi-amber)", dotClass: "lane-estres" },
  { key: "TELEMETRIA_CONTROL", color: "var(--kpi-indigo)", dotClass: "lane-telemetria" },
] as const;

interface ValidationMetricBarProps {
  label: string;
  description: string;
  soloPagos: number | null;
  pagosYGps: number | null;
  uplift?: number | null;
  isAuc?: boolean;
}

function ValidationMetricBar({
  label,
  description,
  soloPagos,
  pagosYGps,
  uplift,
  isAuc = false,
}: ValidationMetricBarProps) {
  const formatVal = (v: number | null) => {
    if (v === null || v === undefined) return "Pendiente de ingesta GPS";
    return isAuc ? v.toFixed(4) : formatMetricRatio(v, "Sin dato");
  };

  const soloPct = soloPagos !== null ? Math.min(100, Math.max(2, soloPagos * 100)) : 0;
  const gpsPct = pagosYGps !== null ? Math.min(100, Math.max(2, pagosYGps * 100)) : 0;

  return (
    <div className="bar-row">
      <div className="bar-row-head">
        <div style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <strong style={{ fontSize: 13 }}>{label}</strong>
          <InfoTooltip align="left" title={label} text={description} />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          <span className="tabular-nums" style={{ fontWeight: 700, color: "var(--gosti-blue)" }}>
            {formatVal(soloPagos)}
          </span>
          {pagosYGps !== null && (
            <span className="badge badge-success tabular-nums" style={{ fontSize: 11 }}>
              GPS: {formatVal(pagosYGps)}
              {uplift !== undefined && uplift !== null ? ` (${formatUplift(uplift)})` : ""}
            </span>
          )}
        </div>
      </div>

      <div className="bar-track" aria-hidden="true">
        <div
          className="bar-fill"
          style={{
            width: `${soloPct}%`,
            backgroundColor: "var(--gosti-blue)",
          }}
        />
      </div>

      {pagosYGps !== null && (
        <div className="bar-track" aria-hidden="true">
          <div
            className="bar-fill"
            style={{
              width: `${gpsPct}%`,
              backgroundColor: "var(--kpi-emerald)",
            }}
          />
        </div>
      )}
    </div>
  );
}

export function ResumenView({
  resumen,
  loading,
  error,
  onRetry,
}: ResumenViewProps) {
  if (loading && !resumen) {
    return (
      <section aria-label="Resumen de cartera">
        <div className="page-header" style={{ alignItems: "center" }}>
          <h1 className="page-title">Resumen de cartera</h1>
          <span className="badge badge-neutral">
            <Loader2 size={13} className="icon-spin" aria-hidden="true" />
            Cargando métricas...
          </span>
        </div>
        <div className="kpi-grid">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="card kpi-card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="skeleton-line" style={{ width: "55%" }} />
              <div className="skeleton-line" style={{ width: "38%", height: 24 }} />
              <div className="skeleton-line" style={{ width: "70%" }} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <div className="alert-banner danger" role="alert" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Reintentar
        </button>
      </div>
    );
  }

  if (!resumen) return null;

  const esc = resumen.escudo_antifriccion;
  const totalProtegidos =
    esc &&
    esc.contratos_prepagado_total !== null &&
    esc.contratos_prepagado_parcial_sem45 !== null &&
    esc.contratos_silencio_gps_tecnico !== null
      ? esc.contratos_prepagado_total +
        esc.contratos_prepagado_parcial_sem45 +
        esc.contratos_silencio_gps_tecnico
      : null;

  const totalEvaluados = resumen.total_contratos_evaluados;
  const top20 = resumen.contratos_top_20;
  const pctTop20 =
    typeof top20 === "number" && typeof totalEvaluados === "number" && totalEvaluados > 0
      ? ((top20 / totalEvaluados) * 100).toFixed(1)
      : null;

  const invisibles = resumen.alertas_invisibles_gps;
  const pctInvisibles =
    typeof invisibles === "number" && typeof top20 === "number" && top20 > 0
      ? ((invisibles / top20) * 100).toFixed(1)
      : null;

  const laneEntries = LANE_VISUALS.map((l) => ({
    ...l,
    titulo: CARRIL_META[l.key]?.titulo ?? l.key,
    val: resumen.distribucion_carriles?.[l.key] ?? null,
  }));
  const laneSum = laneEntries.every((e) => typeof e.val === "number")
    ? laneEntries.reduce((acc, e) => acc + (e.val as number), 0)
    : null;

  const m = resumen.metricas_validacion;
  const gpsPendiente =
    m.recall_top20_global_pagos_y_gps === null ||
    m.recall_top20_nuevos_pagos_y_gps === null;

  const escudoBreakdown = esc
    ? [
        {
          label: "Prepagado total (2/2 cuotas)",
          val: esc.contratos_prepagado_total,
          color: "var(--kpi-emerald)",
        },
        {
          label: "Prepagado parcial (sem. 45)",
          val: esc.contratos_prepagado_parcial_sem45,
          color: "var(--gosti-blue)",
        },
        {
          label: "Silencio técnico GPS al día",
          val: esc.contratos_silencio_gps_tecnico,
          color: "var(--kpi-indigo)",
        },
      ]
    : [];

  return (
    <section aria-label="Resumen de cartera">
      <div className="page-header" style={{ alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <h1 className="page-title">Resumen de cartera</h1>
          <InfoTooltip
            align="left"
            title="Vista ejecutiva"
            text={`Cobertura preventiva y validación temporal al corte ${resumen.fecha_corte_inferencia} (${resumen.regla_negocio_activa}).`}
          />
        </div>
      </div>

      {/* Zona 1: Fila de Veredicto Ejecutivo (4 KPIs con acento semántico y proporciones) */}
      <div className="kpi-grid">
        <div className="card kpi-card kpi-accent-blue">
          <div className="section-eyebrow">Contratos evaluados</div>
          <div className="kpi-value tabular-nums">
            {formatCount(totalEvaluados)}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {formatCount(resumen.total_cuotas_evaluadas)} cuotas en ventana
          </div>
        </div>

        <div className="card kpi-card kpi-accent-red">
          <div className="section-eyebrow">Priorizados (Top 20%)</div>
          <div className="kpi-value tabular-nums" style={{ color: "var(--kpi-red)" }}>
            {formatCount(top20)}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {pctTop20 !== null ? `${pctTop20}% de la cartera` : "Foco principal de gestión"}
          </div>
        </div>

        <div className="card kpi-card kpi-accent-indigo">
          <div className="section-eyebrow">Alertas invisibles GPS</div>
          <div className="kpi-value tabular-nums" style={{ color: "var(--kpi-indigo)" }}>
            {formatCount(invisibles, "Pendiente GPS")}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {pctInvisibles !== null
              ? `${pctInvisibles}% del Top 20% · al día en pagos`
              : "Al día en pagos, detectadas por GPS"}
          </div>
        </div>

        <div className="card kpi-card kpi-accent-emerald">
          <div className="section-eyebrow">Protegidos (Escudo)</div>
          <div className="kpi-value tabular-nums" style={{ color: "var(--kpi-emerald)" }}>
            {formatCount(totalProtegidos, "Pendiente de cálculo")}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {formatCount(esc?.cuotas_prepagadas_csv_cero)} cuotas prepagadas en 0.0%
          </div>
        </div>
      </div>

      {/* Zona 2: Gráficos visuales (Distribución por Carril + Evidencia 2.5x) */}
      <div className="dashboard-2col">
        <div className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
            }}
          >
            <div>
              <div className="section-eyebrow">Priorización operativa</div>
              <h2 style={{ margin: "2px 0 0", fontSize: 16, fontWeight: 700 }}>
                Distribución por carril de atención
              </h2>
            </div>
            {laneSum !== null && (
              <span className="badge badge-neutral tabular-nums">
                {laneSum} en Top 20%
              </span>
            )}
          </div>

          {laneSum !== null && laneSum > 0 && (
            <div
              className="stacked-bar"
              role="img"
              aria-label={`Distribución por carril sobre ${laneSum} contratos`}
            >
              {laneEntries.map((item) => {
                const widthPct = ((item.val as number) / laneSum) * 100;
                return (
                  <div
                    key={item.key}
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: item.color,
                      height: "100%",
                    }}
                    title={`${item.titulo}: ${item.val} (${widthPct.toFixed(1)}%)`}
                  />
                );
              })}
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {laneEntries.map((item) => {
              const sharePct =
                typeof item.val === "number" && laneSum && laneSum > 0
                  ? (item.val / laneSum) * 100
                  : null;
              return (
                <div key={item.key} className="bar-row">
                  <div className="bar-row-head">
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontWeight: 600 }}>
                      <span className={`lane-dot ${item.dotClass}`} aria-hidden="true" />
                      {item.titulo}
                    </span>
                    <span className="tabular-nums" style={{ fontWeight: 700 }}>
                      {item.val === null
                        ? "Pendiente de cálculo"
                        : sharePct !== null
                        ? `${item.val} (${sharePct.toFixed(1)}%)`
                        : item.val}
                    </span>
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <div
                      className="bar-fill"
                      style={{
                        width: sharePct !== null ? `${Math.max(3, sharePct)}%` : "0%",
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Gráfico SVG comparativo del Hallazgo Bonus (2.5x) */}
        <div
          className="card kpi-accent-blue"
          style={{
            padding: 18,
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              gap: 8,
            }}
          >
            <div>
              <div className="section-eyebrow">Hallazgo clave · Evidencia histórica</div>
              <h2
                style={{
                  margin: "2px 0 0",
                  fontSize: 16,
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: 7,
                }}
              >
                <Award size={17} color="var(--gosti-blue)" style={{ flexShrink: 0 }} />
                <span>{resumen.hallazgo_bonus?.titulo ?? "Paradoja de antigüedad y fragmentación"}</span>
              </h2>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
              <span className="badge badge-danger tabular-nums">Riesgo 2.5x</span>
              {resumen.hallazgo_bonus?.descripcion && (
                <InfoTooltip
                  align="right"
                  title="Detalle del hallazgo"
                  text={resumen.hallazgo_bonus.descripcion}
                />
              )}
            </div>
          </div>

          <div
            style={{
              padding: "10px 12px",
              borderRadius: "var(--radius-sm)",
              backgroundColor: "var(--gosti-surface-subtle)",
              border: "1px solid var(--gosti-border)",
              marginTop: "auto",
            }}
          >
            <svg
              viewBox="0 0 460 132"
              width="100%"
              height="132"
              role="img"
              aria-label="Comparativa de riesgo: Cuotas 1 a 12 (10.25%) frente a Cuotas 53+ (25.83%), y 1 pago único (18.56%) frente a más de 1 pago parcial (46.55%)"
            >
              <text x="0" y="13" fontSize="10.5" fill="var(--text-muted)" fontWeight="700">
                ATRASO ≥7 DÍAS POR ANTIGÜEDAD (2.5x)
              </text>

              <text x="0" y="33" fontSize="11" fill="var(--text-secondary)" fontWeight="600">
                Cuotas 1–12
              </text>
              <rect x="122" y="22" width="248" height="13" rx="6.5" fill="var(--gosti-track)" />
              <rect x="122" y="22" width={(10.25 / 50) * 248} height="13" rx="6.5" fill="#94A3B8" />
              <text x="380" y="33" fontSize="11.5" fill="var(--text-primary)" fontWeight="700">
                10.25%
              </text>

              <text x="0" y="54" fontSize="11" fill="var(--text-secondary)" fontWeight="600">
                Cuotas 53+
              </text>
              <rect x="122" y="43" width="248" height="13" rx="6.5" fill="var(--gosti-track)" />
              <rect x="122" y="43" width={(25.83 / 50) * 248} height="13" rx="6.5" fill="var(--gosti-blue)" />
              <text x="380" y="54" fontSize="11.5" fill="var(--gosti-blue-text)" fontWeight="700">
                25.83%
              </text>

              <text x="0" y="81" fontSize="10.5" fill="var(--text-muted)" fontWeight="700">
                RIESGO SEMANAL POR PAGO FRAGMENTADO (2.5x)
              </text>

              <text x="0" y="101" fontSize="11" fill="var(--text-secondary)" fontWeight="600">
                1 pago único
              </text>
              <rect x="122" y="90" width="248" height="13" rx="6.5" fill="var(--gosti-track)" />
              <rect x="122" y="90" width={(18.56 / 50) * 248} height="13" rx="6.5" fill="#94A3B8" />
              <text x="380" y="101" fontSize="11.5" fill="var(--text-primary)" fontWeight="700">
                18.56%
              </text>

              <text x="0" y="122" fontSize="11" fill="var(--text-secondary)" fontWeight="600">
                &gt;1 pago parcial
              </text>
              <rect x="122" y="111" width="248" height="13" rx="6.5" fill="var(--gosti-track)" />
              <rect x="122" y="111" width={(46.55 / 50) * 248} height="13" rx="6.5" fill="var(--kpi-red)" />
              <text x="380" y="122" fontSize="11.5" fill="var(--kpi-red)" fontWeight="700">
                46.55%
              </text>
            </svg>
          </div>
        </div>
      </div>

      {/* Zona 3: Validación temporal y Desglose del Escudo Anti-Fricción */}
      <div className="dashboard-2col">
        <div className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
            }}
          >
            <div>
              <div className="section-eyebrow">Validación temporal</div>
              <h2 style={{ margin: "2px 0 0", fontSize: 16, fontWeight: 700 }}>
                Capacidad predictiva: Solo Pagos
              </h2>
            </div>
            <InfoTooltip
              align="right"
              title="Ventana de validación"
              text={m.ventana_cortes_historicos}
            />
          </div>

          {gpsPendiente && (
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span className="badge badge-blue">Pagos + GPS: Pendiente de ingesta GPS</span>
              <InfoTooltip
                align="left"
                title="Cruce Pagos + GPS"
                text="Métricas combinadas de telemetría aún no procesadas en validación temporal (no equivalen a cero)."
              />
            </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <ValidationMetricBar
              label="Recall@20% Global"
              description="Atrasos ≥ 7 días capturados en el Top 20%"
              soloPagos={m.recall_top20_global_solo_pagos}
              pagosYGps={m.recall_top20_global_pagos_y_gps}
              uplift={m.uplift_global_pp}
            />
            <ValidationMetricBar
              label="Recall@20% Nuevos Episodios"
              description="Contratos que venían < 7 días de atraso"
              soloPagos={m.recall_top20_nuevos_solo_pagos}
              pagosYGps={m.recall_top20_nuevos_pagos_y_gps}
              uplift={m.uplift_nuevos_episodios_pp}
            />
            <ValidationMetricBar
              label="ROC-AUC"
              description="Capacidad general de ordenamiento"
              soloPagos={m.roc_auc_solo_pagos}
              pagosYGps={m.roc_auc_pagos_y_gps}
              isAuc
            />
          </div>
        </div>

        {/* Desglose Escudo Anti-Fricción */}
        {esc && (
          <div className="card" style={{ padding: 18, display: "flex", flexDirection: "column", gap: 14 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <div>
                <div className="section-eyebrow">Protección contra cobranza innecesaria</div>
                <h2
                  style={{
                    margin: "2px 0 0",
                    fontSize: 16,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    gap: 7,
                  }}
                >
                  <Shield size={16} color="var(--kpi-emerald)" />
                  Detalle del Escudo Anti-Fricción
                </h2>
              </div>
              <span className="badge badge-success tabular-nums">
                {totalProtegidos !== null ? `${totalProtegidos} protegidos` : "Pendiente"}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {escudoBreakdown.map((item) => {
                const pct =
                  typeof item.val === "number" && totalProtegidos && totalProtegidos > 0
                    ? (item.val / totalProtegidos) * 100
                    : null;
                return (
                  <div key={item.label} className="bar-row">
                    <div className="bar-row-head">
                      <span style={{ fontWeight: 600 }}>{item.label}</span>
                      <span className="tabular-nums" style={{ fontWeight: 700 }}>
                        {item.val === null
                          ? "Pendiente de ingesta GPS"
                          : pct !== null
                          ? `${item.val} (${pct.toFixed(0)}%)`
                          : item.val}
                      </span>
                    </div>
                    <div className="bar-track" aria-hidden="true">
                      <div
                        className="bar-fill"
                        style={{
                          width: pct !== null ? `${Math.max(4, pct)}%` : "0%",
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              style={{
                marginTop: "auto",
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                backgroundColor: "var(--gosti-surface-subtle)",
                border: "1px solid var(--gosti-border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
              }}
            >
              <span style={{ fontSize: 12.5, color: "var(--text-secondary)", fontWeight: 600 }}>
                Cuotas prepagadas fijadas en 0.0%
              </span>
              <span className="badge badge-neutral tabular-nums">
                {formatCount(esc.cuotas_prepagadas_csv_cero)} cuotas
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
