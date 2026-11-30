import { AlertCircle, Award, Loader2, Shield, Sparkles } from "lucide-react";
import type { ResumenModelo } from "../types/api";
import { CARRIL_META, formatMetricRatio } from "../utils/formatters";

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

export function ResumenView({
  resumen,
  loading,
  error,
  onRetry,
}: ResumenViewProps) {
  if (loading && !resumen) {
    return (
      <div className="card" style={{ padding: 36, textAlign: "center" }}>
        <Loader2 size={24} color="var(--gosti-blue)" />
        <p style={{ margin: "10px 0 0", color: "var(--text-secondary)" }}>
          Cargando resumen ejecutivo...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert-banner danger" role="alert" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <AlertCircle size={18} />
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

  const m = resumen.metricas_validacion;
  const gpsPendiente =
    m.recall_top20_global_pagos_y_gps === null ||
    m.recall_top20_nuevos_pagos_y_gps === null;

  return (
    <section aria-label="Resumen de cartera">
      <div className="page-header">
        <div>
          <h1 className="page-title">Resumen de cartera</h1>
          <p className="page-subtitle">
            Vista ejecutiva de cobertura, priorización y validación temporal al corte{" "}
            <strong>{resumen.fecha_corte_inferencia}</strong>.
          </p>
        </div>
        <span className="badge badge-neutral">
          Modo: {resumen.modo_pipeline} · Regla {resumen.regla_negocio_activa}
        </span>
      </div>

      {/* KPIs compactos */}
      <div className="kpi-grid">
        <div className="card kpi-card">
          <div className="kv-label">Contratos evaluados</div>
          <div className="kpi-value">
            {formatCount(resumen.total_contratos_evaluados)}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {formatCount(resumen.total_cuotas_evaluadas)} cuotas en ventana
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kv-label">Contratos priorizados (Top 20%)</div>
          <div className="kpi-value" style={{ color: "var(--gosti-blue)" }}>
            {formatCount(resumen.contratos_top_20)}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Foco principal de gestión
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kv-label">Alertas invisibles GPS</div>
          <div className="kpi-value">
            {formatCount(resumen.alertas_invisibles_gps, "Pendiente de ingesta GPS")}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            Al día en pagos, detectadas por GPS
          </div>
        </div>

        <div className="card kpi-card">
          <div className="kv-label">Contratos protegidos (Escudo)</div>
          <div className="kpi-value" style={{ color: "var(--success-text)" }}>
            {formatCount(totalProtegidos, "Pendiente de cálculo")}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {formatCount(esc?.cuotas_prepagadas_csv_cero)} cuotas prepagadas en 0.0%
          </div>
        </div>
      </div>

      {/* Distribución por carril */}
      <div className="card" style={{ padding: 18, marginBottom: 16 }}>
        <h2 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700 }}>
          Distribución por carril de atención
        </h2>
        <div className="lanes-grid">
          {["SALUD_ACTIVO", "ESTRES_FLUJO", "TELEMETRIA_CONTROL"].map((key) => {
            const val = resumen.distribucion_carriles?.[key];
            return (
              <div
                key={key}
                style={{
                  padding: 12,
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--gosti-border)",
                  backgroundColor: "#F8FAFC",
                }}
              >
                <div className="kv-label">{CARRIL_META[key]?.titulo ?? key}</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {formatCount(val, "Pendiente de cálculo")}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Comparativa Solo Pagos vs Pagos + GPS */}
      <div className="card" style={{ padding: 18, marginBottom: 16 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            marginBottom: 10,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            Validación temporal: Solo Pagos frente a Pagos + GPS
          </h2>
          <span className="badge badge-blue">
            {m.ventana_cortes_historicos}
          </span>
        </div>

        {gpsPendiente && (
          <div className="alert-banner info" style={{ marginBottom: 12 }}>
            <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              <strong>Métricas GPS aún no calculadas:</strong> los valores mostrados como &ldquo;Pendiente de ingesta GPS&rdquo; corresponden a datos aún no procesados sobre telemetría completa (no equivalen a cero).
            </span>
          </div>
        )}

        <div className="table-wrap" style={{ display: "block" }}>
          <table className="agenda-table">
            <thead>
              <tr>
                <th>Métrica de evaluación</th>
                <th>Modelo Solo Pagos</th>
                <th>Modelo Pagos + GPS</th>
                <th>Diferencia (Uplift)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Recall@20% Global</strong>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    Atrasos ≥ 7 días capturados en el Top 20%
                  </div>
                </td>
                <td style={{ fontWeight: 600 }}>
                  {formatMetricRatio(m.recall_top20_global_solo_pagos, "Sin dato")}
                </td>
                <td style={{ fontWeight: 600 }}>
                  {formatMetricRatio(m.recall_top20_global_pagos_y_gps)}
                </td>
                <td>{formatUplift(m.uplift_global_pp)}</td>
              </tr>
              <tr>
                <td>
                  <strong>Recall@20% Nuevos Episodios</strong>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    Contratos que venían &lt; 7 días de atraso
                  </div>
                </td>
                <td style={{ fontWeight: 600 }}>
                  {formatMetricRatio(m.recall_top20_nuevos_solo_pagos, "Sin dato")}
                </td>
                <td style={{ fontWeight: 600 }}>
                  {formatMetricRatio(m.recall_top20_nuevos_pagos_y_gps)}
                </td>
                <td>{formatUplift(m.uplift_nuevos_episodios_pp)}</td>
              </tr>
              <tr>
                <td>
                  <strong>ROC-AUC</strong>
                  <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                    Capacidad general de ordenamiento
                  </div>
                </td>
                <td style={{ fontWeight: 600 }}>
                  {m.roc_auc_solo_pagos !== null
                    ? m.roc_auc_solo_pagos.toFixed(4)
                    : "Sin dato"}
                </td>
                <td style={{ fontWeight: 600 }}>
                  {m.roc_auc_pagos_y_gps !== null
                    ? m.roc_auc_pagos_y_gps.toFixed(4)
                    : "Pendiente de ingesta GPS"}
                </td>
                <td>—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Hallazgo Bonus */}
      {resumen.hallazgo_bonus && (
        <div
          className="card"
          style={{
            padding: 18,
            borderColor: "#BFDBFE",
            backgroundColor: "var(--gosti-sky-bg)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <Award size={18} color="var(--gosti-blue)" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Hallazgo clave: {resumen.hallazgo_bonus.titulo}
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: 14, color: "var(--text-primary)" }}>
            {resumen.hallazgo_bonus.descripcion}
          </p>
        </div>
      )}

      {/* Desglose Escudo */}
      {esc && (
        <div className="card" style={{ padding: 16, marginTop: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <Shield size={16} color="var(--gosti-blue)" />
            <strong style={{ fontSize: 14 }}>Detalle del Escudo Anti-Fricción</strong>
          </div>
          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">Prepagado total (2/2)</span>
              <span className="kv-value">
                {formatCount(esc.contratos_prepagado_total)}
              </span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Prepagado parcial (sem. 45)</span>
              <span className="kv-value">
                {formatCount(esc.contratos_prepagado_parcial_sem45)}
              </span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Silencio técnico GPS al día</span>
              <span className="kv-value">
                {formatCount(esc.contratos_silencio_gps_tecnico, "Pendiente de ingesta GPS")}
              </span>
            </div>
            <div className="kv-item">
              <span className="kv-label">Cuotas prepagadas en 0.0%</span>
              <span className="kv-value">
                {formatCount(esc.cuotas_prepagadas_csv_cero)}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
