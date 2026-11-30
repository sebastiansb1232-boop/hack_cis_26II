import { ArrowRight, Shield, Sparkles } from "lucide-react";
import type { AlertaContrato, ResumenModelo } from "../types/api";
import {
  CARRIL_META,
  PROTECCION_META,
  formatPercent,
} from "../utils/formatters";

interface CarteraViewProps {
  allAlertas: AlertaContrato[];
  protegidos: AlertaContrato[];
  resumen: ResumenModelo | null;
  loading: boolean;
  onOpenLaneInAgenda: (carril: string) => void;
  onOpenEscudoInAgenda: () => void;
  onSelectContract: (id: string) => void;
}

const LANE_ORDER = ["SALUD_ACTIVO", "ESTRES_FLUJO", "TELEMETRIA_CONTROL"] as const;

export function CarteraView({
  allAlertas,
  protegidos,
  resumen,
  loading,
  onOpenLaneInAgenda,
  onOpenEscudoInAgenda,
  onSelectContract,
}: CarteraViewProps) {
  function countLane(carril: string): number {
    const fromResumen = resumen?.distribucion_carriles?.[carril];
    if (typeof fromResumen === "number") return fromResumen;
    return allAlertas.filter((a) => !a.protegido && a.carril_triage === carril)
      .length;
  }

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
      <div className="page-header">
        <div>
          <h1 className="page-title">Cartera de contratos</h1>
          <p className="page-subtitle">
            Organización preventiva en tres carriles de gestión y un Escudo Anti-Fricción para evitar cobranza innecesaria.
          </p>
        </div>
      </div>

      {/* Tres Carriles */}
      <div className="lanes-grid" style={{ marginBottom: 22 }}>
        {LANE_ORDER.map((laneKey) => {
          const meta = CARRIL_META[laneKey];
          const count = countLane(laneKey);
          return (
            <article
              key={laneKey}
              className="card"
              style={{
                padding: 18,
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 14,
              }}
            >
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    {meta.titulo}
                  </h2>
                  <span className="badge badge-blue" style={{ flexShrink: 0 }}>
                    {loading && typeof resumen?.distribucion_carriles?.[laneKey] !== "number"
                      ? "Cargando..."
                      : `${count} priorizados`}
                  </span>
                </div>

                <p
                  style={{
                    margin: "0 0 12px",
                    fontSize: 13,
                    color: "var(--text-secondary)",
                  }}
                >
                  {meta.descripcion}
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {meta.arquetipos.map((arq) => (
                    <div
                      key={arq.id}
                      style={{
                        padding: 10,
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "#F8FAFC",
                        border: "1px solid var(--gosti-border)",
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                        {arq.titulo}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-secondary)",
                          marginTop: 2,
                        }}
                      >
                        {arq.detalle}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onOpenLaneInAgenda(laneKey)}
              >
                Ver contratos de este carril
                <ArrowRight size={15} />
              </button>
            </article>
          );
        })}
      </div>

      {/* Escudo Anti-Fricción (vista propia dentro de la cartera) */}
      <section
        className="card"
        style={{ padding: 20 }}
        aria-label="Escudo Anti-Fricción"
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 14,
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Shield size={18} color="var(--gosti-blue)" />
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                Escudo Anti-Fricción
              </h2>
              <span className="badge badge-success">Protección operativa</span>
            </div>
            <p
              style={{
                margin: "4px 0 0",
                fontSize: 13,
                color: "var(--text-secondary)",
              }}
            >
              No es una cuarta categoría de riesgo: agrupa contratos protegidos de cobranza agresiva por pagos adelantados o falla técnica GPS al día.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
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
                  padding: 12,
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--gosti-sky-bg)",
                  border: "1px solid #BFDBFE",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 4,
                  }}
                >
                  <strong style={{ fontSize: 13 }}>{info.titulo}</strong>
                  <span className="badge badge-blue">
                    {total === null ? "Sin dato" : `${total} contratos`}
                  </span>
                </div>
                <p style={{ margin: "0 0 6px", fontSize: 12, color: "var(--text-primary)" }}>
                  {info.alcance}
                </p>
                <p style={{ margin: 0, fontSize: 12, color: "var(--text-secondary)" }}>
                  <strong>Acción:</strong> {info.accion}
                </p>
              </div>
            );
          })}
        </div>

        {protegidos.length > 0 && (
          <div className="table-wrap">
            <table className="agenda-table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Unidad</th>
                  <th>Motivo de protección</th>
                  <th>Alcance de cobertura</th>
                  <th>Prob. cuota activa</th>
                </tr>
              </thead>
              <tbody>
                {protegidos.map((p) => {
                  const meta = p.motivo_proteccion
                    ? PROTECCION_META[p.motivo_proteccion]
                    : undefined;
                  return (
                    <tr
                      key={p.id_contrato}
                      className="agenda-row"
                      onClick={() => onSelectContract(p.id_contrato)}
                    >
                      <td style={{ fontWeight: 700 }}>{p.id_contrato}</td>
                      <td>{p.codigo_unidad}</td>
                      <td>
                        <span className="badge badge-success">
                          <Sparkles size={11} />
                          {meta?.titulo ?? p.motivo_proteccion ?? "Protegido"}
                        </span>
                      </td>
                      <td style={{ fontSize: 13 }}>
                        {p.motivo_proteccion === "PREPAGADO_PARCIAL_SEM45"
                          ? "Cubre solo semana 45 (semana 46 sigue activa)"
                          : p.motivo_proteccion === "PREPAGADO_TOTAL"
                          ? "Cubre ambas cuotas (2–15 nov)"
                          : "Al día en pagos · derivar a soporte técnico GPS"}
                      </td>
                      <td style={{ fontWeight: 600 }}>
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
