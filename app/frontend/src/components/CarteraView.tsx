import { AlertCircle, ArrowRight, Shield, Sparkles } from "lucide-react";
import type { AlertaContrato, ResumenModelo } from "../types/api";
import {
  CARRIL_META,
  PROTECCION_META,
  formatPercent,
  formatSeveridad,
} from "../utils/formatters";
import { InfoTooltip } from "./InfoTooltip";

interface CarteraViewProps {
  allAlertas: AlertaContrato[];
  protegidos: AlertaContrato[];
  resumen: ResumenModelo | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenLaneInAgenda: (carril: string) => void;
  onOpenEscudoInAgenda: () => void;
  onSelectContract: (id: string) => void;
}

const LANE_ORDER = ["SALUD_ACTIVO", "ESTRES_FLUJO", "TELEMETRIA_CONTROL"] as const;

const LANE_STYLE: Record<
  string,
  { accentClass: string; dotClass: string; barColor: string }
> = {
  SALUD_ACTIVO: {
    accentClass: "kpi-accent-red",
    dotClass: "lane-salud",
    barColor: "var(--kpi-red)",
  },
  ESTRES_FLUJO: {
    accentClass: "kpi-accent-amber",
    dotClass: "lane-estres",
    barColor: "var(--kpi-amber)",
  },
  TELEMETRIA_CONTROL: {
    accentClass: "kpi-accent-indigo",
    dotClass: "lane-telemetria",
    barColor: "var(--kpi-indigo)",
  },
};

export function CarteraView({
  allAlertas,
  protegidos,
  resumen,
  loading,
  error,
  onRetry,
  onOpenLaneInAgenda,
  onOpenEscudoInAgenda,
  onSelectContract,
}: CarteraViewProps) {
  function countLane(carril: string): number | null {
    const fromResumen = resumen?.distribucion_carriles?.[carril];
    if (typeof fromResumen === "number") return fromResumen;
    if (fromResumen === null) return null;
    if (allAlertas.length === 0 && loading) return null;
    return allAlertas.filter((a) => !a.protegido && a.carril_triage === carril)
      .length;
  }

  const laneCounts = LANE_ORDER.map((k) => countLane(k));
  const totalTop20 =
    typeof resumen?.contratos_top_20 === "number" && resumen.contratos_top_20 > 0
      ? resumen.contratos_top_20
      : laneCounts.every((v): v is number => typeof v === "number")
      ? laneCounts.reduce((acc, v) => acc + v, 0)
      : null;

  function countProtegidosByMotivo(motivo: string): number | null {
    if (motivo === "PREPAGADO_TOTAL") {
      return (
        resumen?.escudo_antifriccion?.contratos_prepagado_total ??
        protegidos.filter((p) => p.motivo_proteccion === motivo).length
      );
    }
    if (motivo === "PREPAGADO_PARCIAL_SEM45") {
      return (
        resumen?.escudo_antifriccion?.contratos_prepagado_parcial_sem45 ??
        protegidos.filter((p) => p.motivo_proteccion === motivo).length
      );
    }
    if (motivo === "SILENCIO_GPS_TECNICO") {
      return (
        resumen?.escudo_antifriccion?.contratos_silencio_gps_tecnico ??
        protegidos.filter((p) => p.motivo_proteccion === motivo).length
      );
    }
    return null;
  }

  return (
    <section aria-label="Cartera de contratos y tres carriles">
      <div className="page-header" style={{ alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <h1 className="page-title">Cartera de contratos</h1>
          <InfoTooltip
            align="left"
            title="Estructura de cartera"
            text="Organización preventiva en tres carriles de gestión y Escudo Anti-Fricción para evitar cobranza innecesaria."
          />
        </div>
      </div>

      {error && (
        <div
          className="alert-banner danger"
          role="alert"
          style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}
        >
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <AlertCircle size={17} aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
            Reintentar
          </button>
        </div>
      )}

      {/* Tres Carriles limpios con descripciones en popover (i) */}
      <div className="lanes-grid" style={{ marginBottom: 20 }}>
        {LANE_ORDER.map((laneKey) => {
          const meta = CARRIL_META[laneKey];
          const styleMeta = LANE_STYLE[laneKey];
          const count = countLane(laneKey);
          const laneItems = allAlertas.filter(
            (a) => !a.protegido && a.carril_triage === laneKey
          );
          const sevCounts = (["ROJO", "NARANJA", "AMBAR", "VERDE"] as const)
            .map((niv) => ({
              sev: formatSeveridad(niv),
              total: laneItems.filter(
                (a) => formatSeveridad(a.nivel_severidad, a.probabilidad_atraso).nivel === niv
              ).length,
            }))
            .filter((entry) => entry.total > 0);
          const pct =
            typeof count === "number" && typeof totalTop20 === "number" && totalTop20 > 0
              ? (count / totalTop20) * 100
              : null;

          return (
            <article
              key={laneKey}
              className={`card ${styleMeta.accentClass}`}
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
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <h2
                  style={{
                    margin: 0,
                    fontSize: 16,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <span className={`lane-dot ${styleMeta.dotClass}`} aria-hidden="true" />
                  <span>{meta.titulo}</span>
                  <InfoTooltip
                    align="left"
                    title={meta.titulo}
                    text={meta.descripcion}
                  />
                </h2>
                <span className="badge badge-neutral tabular-nums" style={{ flexShrink: 0 }}>
                  {count === null
                    ? loading
                      ? "Cargando..."
                      : "Sin dato"
                    : pct !== null
                    ? `${count} · ${pct.toFixed(1)}%`
                    : `${count} priorizados`}
                </span>
              </div>

              <div className="bar-track" aria-hidden="true">
                <div
                  className="bar-fill"
                  style={{
                    width: pct !== null ? `${Math.min(100, Math.max(4, pct))}%` : "0%",
                    backgroundColor: styleMeta.barColor,
                  }}
                />
              </div>

              {sevCounts.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {sevCounts.map(({ sev, total }) => (
                    <span
                      key={sev.nivel}
                      className={`sev-badge ${sev.toneClass} tabular-nums`}
                      title={sev.descripcion}
                    >
                      <span className="sev-square" aria-hidden="true" />
                      <span>
                        {sev.etiqueta.replace("Severidad ", "")}: {total}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  flex: 1,
                }}
              >
                {meta.arquetipos.map((arq) => (
                  <div
                    key={arq.id}
                    style={{
                      padding: "10px 12px",
                      borderRadius: "var(--radius-sm)",
                      backgroundColor: "var(--gosti-surface-subtle)",
                      border: "1px solid var(--gosti-border)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{arq.titulo}</span>
                    <InfoTooltip
                      align="right"
                      title={arq.titulo}
                      text={arq.detalle}
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ marginTop: "auto" }}
                onClick={() => onOpenLaneInAgenda(laneKey)}
              >
                Ver contratos de este carril
                <ArrowRight size={15} />
              </button>
            </article>
          );
        })}
      </div>

      {/* Escudo Anti-Fricción */}
      <section
        className="card kpi-accent-emerald"
        style={{ padding: 20 }}
        aria-label="Escudo Anti-Fricción"
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 16,
            marginBottom: 14,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <Shield size={18} color="var(--kpi-emerald)" />
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
              Escudo Anti-Fricción
            </h2>
            <span className="badge badge-success">Protección operativa</span>
            <InfoTooltip
              align="left"
              title="Escudo Anti-Fricción"
              text="Agrupa contratos protegidos de cobranza agresiva por pagos adelantados o falla técnica GPS al día."
            />
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ flexShrink: 0 }}
            onClick={onOpenEscudoInAgenda}
          >
            Abrir en Agenda
            <ArrowRight size={14} />
          </button>
        </div>

        <div className="lanes-grid" style={{ marginBottom: 16 }}>
          {(
            [
              "PREPAGADO_TOTAL",
              "PREPAGADO_PARCIAL_SEM45",
              "SILENCIO_GPS_TECNICO",
            ] as const
          ).map((motivo) => {
            const info = PROTECCION_META[motivo];
            const total = countProtegidosByMotivo(motivo);
            return (
              <div
                key={motivo}
                style={{
                  padding: "11px 12px",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--gosti-sky-bg)",
                  border: "1px solid var(--gosti-blue-border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <div style={{ display: "inline-flex", alignItems: "center", gap: 5, minWidth: 0 }}>
                  <strong style={{ fontSize: 13 }}>{info.titulo}</strong>
                  <InfoTooltip
                    align="left"
                    title={info.titulo}
                    text={`${info.alcance} Acción: ${info.accion}`}
                  />
                </div>
                <span className="badge badge-blue tabular-nums" style={{ flexShrink: 0 }}>
                  {total === null ? "Sin dato" : `${total}`}
                </span>
              </div>
            );
          })}
        </div>

        {protegidos.length > 0 && (
          <div className="table-wrap">
            <table className="agenda-table">
              <thead>
                <tr>
                  <th scope="col">Cliente</th>
                  <th scope="col">Unidad</th>
                  <th scope="col">Motivo de protección</th>
                  <th scope="col">Severidad</th>
                  <th scope="col">Alcance de cobertura</th>
                  <th scope="col">Prob. cuota activa</th>
                </tr>
              </thead>
              <tbody>
                {protegidos.map((p) => {
                  const meta = p.motivo_proteccion
                    ? PROTECCION_META[p.motivo_proteccion]
                    : undefined;
                  const sev = formatSeveridad(p.nivel_severidad, p.probabilidad_atraso);
                  return (
                    <tr
                      key={p.id_contrato}
                      className="agenda-row"
                      tabIndex={0}
                      aria-label={`Abrir contrato protegido ${p.id_contrato} en Agenda`}
                      onClick={() => onSelectContract(p.id_contrato)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectContract(p.id_contrato);
                        }
                      }}
                    >
                      <td style={{ fontWeight: 700 }}>{p.id_contrato}</td>
                      <td>{p.codigo_unidad}</td>
                      <td>
                        <span className="badge badge-success">
                          <Sparkles size={11} aria-hidden="true" />
                          {meta?.titulo ?? p.motivo_proteccion ?? "Protegido"}
                        </span>
                      </td>
                      <td>
                        <span className={`sev-badge ${sev.toneClass}`} title={sev.descripcion}>
                          <span className="sev-square" aria-hidden="true" />
                          <span>{sev.etiqueta}</span>
                        </span>
                      </td>
                      <td style={{ fontSize: 13 }}>
                        {p.motivo_proteccion === "PREPAGADO_PARCIAL_SEM45"
                          ? "Cubre solo semana 45 (semana 46 sigue activa)"
                          : p.motivo_proteccion === "PREPAGADO_TOTAL"
                          ? "Cubre ambas cuotas (2–15 nov)"
                          : "Al día en pagos · soporte técnico GPS"}
                      </td>
                      <td className="tabular-nums" style={{ fontWeight: 600 }}>
                        {formatPercent(p.probabilidad_atraso, 0, "Sin dato")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
