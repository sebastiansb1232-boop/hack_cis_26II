import {
  Activity,
  AlertTriangle,
  Clock,
  History,
  Info,
  Loader2,
  MessageSquare,
  Phone,
  WifiOff,
} from "lucide-react";
import type { ContratoDetalle } from "../types/api";
import {
  formatCanal,
  formatFranja,
  formatNumber,
  formatPercent,
  formatSignedPercent,
} from "../utils/formatters";
import { HistoricalRouteMap } from "./HistoricalRouteMap";

interface ClientVisualStageProps {
  detalle: ContratoDetalle | null;
  loading: boolean;
  error: string | null;
  fechaCorte: string;
  showTrayecto: boolean;
  trayectoDias: 7 | 14;
  trayectoLoading: boolean;
  trayectoError: string | null;
  onLoadTrayecto: (dias: 7 | 14) => void;
  onHideTrayecto: () => void;
}

function getSemaforoInfo(detalle: ContratoDetalle): {
  tone: "semaforo-verde" | "semaforo-ambar" | "semaforo-gris";
  titulo: string;
  texto: string;
} {
  const c = detalle.contacto_optimo;
  const sinVentana =
    !c ||
    detalle.estado_gps === "SIN_SENAL" ||
    c.confianza_ventana === "SIN_VENTANA_CONFIABLE" ||
    c.franja_horaria === "SIN_VENTANA_CONFIABLE";

  if (sinVentana) {
    return {
      tone: "semaforo-gris",
      titulo: "Cobertura histórica insuficiente",
      texto:
        "No existe ventana histórica confiable (< 2 días válidos o sin señal). Usa WhatsApp corto.",
    };
  }
  if (c.canal_sugerido === "NO_CONTACTAR_COBRANZA") {
    return {
      tone: "semaforo-gris",
      titulo: "Contacto de cobranza bloqueado",
      texto: "Contrato protegido por Escudo Anti-Fricción.",
    };
  }
  if (
    c.canal_sugerido === "LLAMADA_PREVENTIVA" &&
    c.nivel_friccion_vial !== "ALTA"
  ) {
    return {
      tone: "semaforo-verde",
      titulo: "Baja fricción histórica",
      texto:
        "Menor tiempo en movimiento en esta franja. Nunca llamar si conduce.",
    };
  }
  return {
    tone: "semaforo-ambar",
    titulo: "Alta fricción vial / actividad",
    texto:
      "Franja histórica con congestión o alto movimiento. Evitar llamada; usar WhatsApp.",
  };
}

function RiskDonut({
  probabilidad,
  prioridad,
}: {
  probabilidad: number | null;
  prioridad: string;
}) {
  const pct = probabilidad !== null ? Math.round(probabilidad * 100) : null;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const offset =
    pct !== null ? circumference * (1 - Math.min(100, Math.max(0, pct)) / 100) : circumference;

  const strokeColor =
    prioridad === "ALTA"
      ? "#DC2626"
      : prioridad === "MEDIA"
      ? "#D97706"
      : "#2563EB";

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth="9"
        />
        {pct !== null && (
          <circle
            cx="48"
            cy="48"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            transform="rotate(-90 48 48)"
          />
        )}
        <text
          x="48"
          y="46"
          textAnchor="middle"
          fontSize="18"
          fontWeight="700"
          fill="#0F172A"
        >
          {pct !== null ? `${pct}%` : "N/D"}
        </text>
        <text
          x="48"
          y="62"
          textAnchor="middle"
          fontSize="10"
          fill="#64748B"
        >
          riesgo 2 sem
        </text>
      </svg>

      <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.4 }}>
        <strong style={{ color: "var(--text-primary)", display: "block", marginBottom: 2 }}>
          Riesgo de atraso ≥ 7 días
        </strong>
        Estimación en las próximas dos semanas; es guía de priorización, no certeza de incumplimiento.
      </div>
    </div>
  );
}

export function ClientVisualStage({
  detalle,
  loading,
  error,
  fechaCorte,
  showTrayecto,
  trayectoDias,
  trayectoLoading,
  trayectoError,
  onLoadTrayecto,
  onHideTrayecto,
}: ClientVisualStageProps) {
  if (error) {
    return (
      <div className="alert-banner danger" role="alert">
        <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>{error}</span>
      </div>
    );
  }

  if (loading && !detalle) {
    return (
      <div className="card" style={{ padding: 28, textAlign: "center" }}>
        <Loader2 size={22} color="var(--gosti-blue)" />
        <p style={{ margin: "8px 0 0", color: "var(--text-secondary)" }}>
          Cargando visualización del cliente...
        </p>
      </div>
    );
  }

  if (!detalle) {
    return (
      <div className="card" style={{ padding: 24, textAlign: "center", color: "var(--text-secondary)" }}>
        Selecciona un contrato de la lista inferior para visualizar su actividad operativa y recomendación de contacto.
      </div>
    );
  }

  const km7 = detalle.pulso_operativo?.km_diarios_7d ?? null;
  const km30 = detalle.pulso_operativo?.km_diarios_base_30d ?? null;
  const maxKm = Math.max(km7 ?? 0, km30 ?? 0, 1);
  const semaforo = getSemaforoInfo(detalle);

  return (
    <div className="visual-stage-grid" aria-label="Detalle visual del cliente seleccionado">
      {/* Tarjeta izquierda: Actividad operativa + Recorrido histórico */}
      <section className="card stage-card" aria-label="Actividad operativa y recorrido histórico">
        <div className="stage-card-header">
          <div>
            <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
              <Activity size={16} color="var(--gosti-blue)" />
              Actividad operativa y recorrido histórico
            </h2>
            <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
              Histórico al corte {fechaCorte} · no es ubicación en vivo · sin coordenadas
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {showTrayecto && (
              <select
                className="select"
                style={{ width: "auto", padding: "4px 8px", fontSize: 12 }}
                aria-label="Período del recorrido histórico"
                value={trayectoDias}
                onChange={(e) => onLoadTrayecto(Number(e.target.value) as 7 | 14)}
              >
                <option value={7}>Últimos 7 días</option>
                <option value={14}>Últimos 14 días (máx.)</option>
              </select>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                showTrayecto ? onHideTrayecto() : onLoadTrayecto(trayectoDias)
              }
              disabled={trayectoLoading}
            >
              {trayectoLoading ? (
                <>
                  <Loader2 size={13} /> Consultando...
                </>
              ) : showTrayecto ? (
                <>
                  <History size={13} /> Ver pulso
                </>
              ) : (
                <>
                  <History size={13} /> Ver recorrido histórico
                </>
              )}
            </button>
          </div>
        </div>

        {detalle.estado_gps === "SIN_SENAL" && (
          <div className="alert-banner warn">
            <WifiOff size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              <strong>Sin señal GPS. No asumir inactividad:</strong> no hay reportes recientes para estimar actividad ni ventana horaria.
            </span>
          </div>
        )}

        {!showTrayecto && (
          <>
            {km7 !== null && km30 !== null ? (
              <>
                <div
                  style={{
                    padding: 12,
                    borderRadius: "var(--radius-sm)",
                    backgroundColor: "#F8FAFC",
                    border: "1px solid var(--gosti-border)",
                  }}
                >
                  <svg
                    viewBox="0 0 445 96"
                    width="100%"
                    height="96"
                    role="img"
                    aria-label={`Comparación de kilometraje diario: ${km7} km en 7 días frente a ${km30} km base de 30 días`}
                  >
                    <text x="0" y="18" fontSize="11" fill="#475569" fontWeight="600">
                      Últimos 7 días
                    </text>
                    <rect x="110" y="7" width="240" height="16" rx="8" fill="#E2E8F0" />
                    <rect
                      x="110"
                      y="7"
                      width={Math.max(8, (km7 / maxKm) * 240)}
                      height="16"
                      rx="8"
                      fill="#2563EB"
                    />
                    <text x="360" y="19" fontSize="11.5" fill="#0F172A" fontWeight="700">
                      {km7.toFixed(1)} km/d
                    </text>

                    <text x="0" y="54" fontSize="11" fill="#475569" fontWeight="600">
                      Línea base 30d
                    </text>
                    <rect x="110" y="43" width="240" height="16" rx="8" fill="#E2E8F0" />
                    <rect
                      x="110"
                      y="43"
                      width={Math.max(8, (km30 / maxKm) * 240)}
                      height="16"
                      rx="8"
                      fill="#94A3B8"
                    />
                    <text x="360" y="55" fontSize="11.5" fill="#0F172A" fontWeight="700">
                      {km30.toFixed(1)} km/d
                    </text>

                    <text x="0" y="84" fontSize="11" fill="#64748B">
                      Variación frente a su promedio habitual:{" "}
                      {formatSignedPercent(detalle.pulso_operativo?.variacion_km_pct)}
                    </text>
                  </svg>
                </div>

                <div className="kv-grid">
                  <div className="kv-item">
                    <span className="kv-label">Km diarios (7d)</span>
                    <span className="kv-value">{formatNumber(km7, "km/día")}</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Base (30d)</span>
                    <span className="kv-value">{formatNumber(km30, "km/día")}</span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Variación</span>
                    <span className="kv-value">
                      {formatSignedPercent(detalle.pulso_operativo?.variacion_km_pct)}
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Horas activas (7d)</span>
                    <span className="kv-value">
                      {formatNumber(detalle.pulso_operativo?.horas_activas_7d, "h")}
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Días trabajados</span>
                    <span className="kv-value">
                      {formatNumber(detalle.pulso_operativo?.dias_trabajados_7d, "días", 0)}
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Mayor parada</span>
                    <span className="kv-value">
                      {formatNumber(detalle.pulso_operativo?.max_parada_horas_7d, "h")}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div className="alert-banner info">
                <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Métricas de actividad: <strong>Pendiente de ingesta GPS</strong> (no equivale a cero). Gestiona este contrato por su historial de pagos y alertas técnicas.
                </span>
              </div>
            )}
          </>
        )}

        {/* Recorrido histórico bajo demanda (P2) */}
        {showTrayecto && (
          <div>
            {trayectoError && (
              <div className="alert-banner danger">
                <AlertTriangle size={16} />
                <span>{trayectoError}</span>
              </div>
            )}

            {!trayectoLoading && !trayectoError && detalle.trayecto_historico?.disponible && (
              <div>
                <div className="alert-banner info" style={{ marginBottom: 8 }}>
                  <Clock size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span style={{ fontSize: 12 }}>
                    <strong>Recorrido histórico (no en vivo).</strong> Corte:{" "}
                    {detalle.trayecto_historico.fecha_corte ?? fechaCorte} · Rango:{" "}
                    {detalle.trayecto_historico.rango_desde} a{" "}
                    {detalle.trayecto_historico.rango_hasta} ·{" "}
                    {detalle.trayecto_historico.puntos_incluidos ?? 0}/
                    {detalle.trayecto_historico.max_puntos ?? 1500} pts ·{" "}
                    {detalle.trayecto_historico.gps_spike_excluidos ?? 0} <code>gps_spike</code> excluidos.
                  </span>
                </div>

                {detalle.trayecto_historico.segmentos &&
                  detalle.trayecto_historico.segmentos.length > 0 && (
                    <HistoricalRouteMap trayecto={detalle.trayecto_historico} />
                  )}

                {detalle.trayecto_historico.segmentos &&
                  detalle.trayecto_historico.segmentos.length > 0 && (
                    <div className="timeline-list">
                      {detalle.trayecto_historico.segmentos.map((seg) => (
                        <div key={seg.id} className="timeline-item">
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                              {seg.tipo === "drive" ? "Recorrido" : "Parada"} · {seg.fecha} (
                              {seg.hora_inicio}–{seg.hora_fin})
                            </div>
                            <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                              {seg.distancia_km !== null
                                ? `${seg.distancia_km.toFixed(1)} km`
                                : "Sin distancia"}{" "}
                              · {seg.duracion_min ?? 0} min
                              {seg.velocidad_prom_kmh
                                ? ` · ${seg.velocidad_prom_kmh.toFixed(1)} km/h`
                                : ""}
                              {seg.unido_tras_silencio
                                ? " · Tramo separado tras silencio GPS"
                                : ""}
                            </div>
                          </div>
                          <span
                            className={`badge ${
                              seg.tipo === "drive" ? "badge-blue" : "badge-neutral"
                            }`}
                          >
                            {seg.tipo === "drive" ? "Movimiento" : "Parada"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                {detalle.trayecto_historico.eventos &&
                  detalle.trayecto_historico.eventos.length > 0 && (
                    <div className="timeline-list">
                      {detalle.trayecto_historico.eventos.map((ev) => (
                        <div key={ev.id} className="timeline-item">
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 12.5 }}>
                              {ev.etiqueta}
                            </div>
                            <div style={{ fontSize: 11.5, color: "var(--text-secondary)" }}>
                              {ev.timestamp_lima} (hora Lima)
                            </div>
                          </div>
                          {(ev.type === "zone_in" || ev.type === "zone_out") && (
                            <span className="badge badge-blue">{ev.type}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
              </div>
            )}

            {!trayectoLoading && !trayectoError && !detalle.trayecto_historico?.disponible && (
              <div className="alert-banner warn">
                <Info size={16} />
                <span>
                  No hay recorrido histórico disponible para este contrato en la ventana consultada.
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Tarjeta derecha: Anillo de riesgo + Franja histórica sugerida */}
      <section className="card stage-card" aria-label="Riesgo y recomendación de contacto">
        <div className="stage-card-header">
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
            {detalle.contacto_optimo?.canal_sugerido === "LLAMADA_PREVENTIVA" ? (
              <Phone size={16} color="var(--gosti-blue)" />
            ) : (
              <MessageSquare size={16} color="var(--gosti-blue)" />
            )}
            Riesgo y franja histórica
          </h2>
          <span className="badge badge-neutral">
            {formatPercent(detalle.probabilidad_atraso, 0, "N/D")}
          </span>
        </div>

        <RiskDonut
          probabilidad={detalle.probabilidad_atraso}
          prioridad={detalle.prioridad}
        />

        <div className={`semaforo-box ${semaforo.tone}`}>
          <div style={{ fontWeight: 700, fontSize: 12.5 }}>{semaforo.titulo}</div>
          <div style={{ fontSize: 12, marginTop: 2 }}>{semaforo.texto}</div>
        </div>

        <div className="kv-grid">
          <div className="kv-item">
            <span className="kv-label">Franja histórica sugerida</span>
            <span className="kv-value">
              {formatFranja(detalle.contacto_optimo?.franja_horaria)}
            </span>
          </div>
          <div className="kv-item">
            <span className="kv-label">Canal recomendado</span>
            <span className="kv-value">
              {formatCanal(detalle.contacto_optimo?.canal_sugerido)}
            </span>
          </div>
          <div className="kv-item">
            <span className="kv-label">Cobertura histórica</span>
            <span className="kv-value">
              {detalle.contacto_optimo?.confianza_ventana === "SIN_VENTANA_CONFIABLE" ||
              !detalle.contacto_optimo?.dias_con_cobertura_franja
                ? "Sin ventana confiable"
                : `${detalle.contacto_optimo.dias_con_cobertura_franja} días (${
                    detalle.contacto_optimo.confianza_ventana ?? "N/D"
                  })`}
            </span>
          </div>
          <div className="kv-item">
            <span className="kv-label">% hist. en movimiento</span>
            <span className="kv-value">
              {detalle.contacto_optimo?.pct_tiempo_en_movimiento_franja !== null &&
              detalle.contacto_optimo?.pct_tiempo_en_movimiento_franja !== undefined
                ? `${detalle.contacto_optimo.pct_tiempo_en_movimiento_franja.toFixed(1)}%`
                : "Sin ventana confiable"}
            </span>
          </div>
          <div className="kv-item">
            <span className="kv-label">Día habitual de pago</span>
            <span className="kv-value">
              {detalle.contacto_optimo?.dia_habitual_pago || "Sin patrón claro"}
            </span>
          </div>
          <div className="kv-item">
            <span className="kv-label">Tono de gestión</span>
            <span className="kv-value">{detalle.tono_gestion}</span>
          </div>
        </div>

        <p style={{ margin: 0, fontSize: 11, color: "var(--text-muted)" }}>
          La cobertura (ALTA/MEDIA) mide días válidos en el histórico; no indica disponibilidad en vivo ni probabilidad de respuesta.
        </p>
      </section>
    </div>
  );
}
