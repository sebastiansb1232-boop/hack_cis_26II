import { useMemo } from "react";
import {
  AlertCircle,
  ArrowUpDown,
  Clock,
  FilterX,
  Loader2,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import type {
  AlertaContrato,
  ContratoDetalle,
  GestionHumana,
  ResumenModelo,
} from "../types/api";
import {
  formatArquetipo,
  formatCanal,
  formatCarril,
  formatEstadoGestion,
  formatFranja,
  formatPercent,
} from "../utils/formatters";
import { ClientActionRail } from "./ClientActionRail";
import { ClientVisualStage } from "./ClientVisualStage";

export type AgendaTab =
  | "prioridad_alta"
  | "08:00-11:00"
  | "11:00-14:00"
  | "14:00-17:00"
  | "17:00-19:00"
  | "solo_whatsapp"
  | "escudo";

export interface AgendaFiltersState {
  tab: AgendaTab;
  carril: string;
  prioridad: string;
  franja: string;
  canal: string;
  soloInvisible: boolean;
  sortBy: "probabilidad" | "prioridad";
}

interface AgendaViewProps {
  items: AlertaContrato[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  filters: AgendaFiltersState;
  selectedId: string | null;
  selectedDetail: ContratoDetalle | null;
  detailLoading: boolean;
  detailError: string | null;
  showTrayecto: boolean;
  trayectoDias: 7 | 14;
  trayectoLoading: boolean;
  trayectoError: string | null;
  resumen: ResumenModelo | null;
  fechaCorte: string;
  onChangeFilters: (next: AgendaFiltersState) => void;
  onResetFilters: () => void;
  onSelectContract: (id: string) => void;
  onLoadTrayecto: (dias: 7 | 14) => void;
  onHideTrayecto: () => void;
  onGestionSaved: (idContrato: string, gestion: GestionHumana) => void;
  onRetry: () => void;
}

const TABS: Array<{ id: AgendaTab; label: string }> = [
  { id: "prioridad_alta", label: "Prioridad alta" },
  { id: "08:00-11:00", label: "08:00–11:00" },
  { id: "11:00-14:00", label: "11:00–14:00" },
  { id: "14:00-17:00", label: "14:00–17:00" },
  { id: "17:00-19:00", label: "17:00–19:00" },
  { id: "solo_whatsapp", label: "Solo WhatsApp" },
  { id: "escudo", label: "Escudo Anti-Fricción" },
];

const PRIORIDAD_RANK: Record<string, number> = {
  ALTA: 3,
  MEDIA: 2,
  BAJA: 1,
};

function prioridadBadgeClass(prioridad: string): string {
  if (prioridad === "ALTA") return "badge-danger";
  if (prioridad === "MEDIA") return "badge-warn";
  return "badge-neutral";
}

function gestionBadgeClass(estado?: string): string {
  if (!estado || estado === "pendiente") return "badge-neutral";
  if (estado === "contactado" || estado === "reestructuracion") return "badge-success";
  if (estado === "ticket_tecnico") return "badge-blue";
  return "badge-warn";
}

export function AgendaView({
  items,
  loading,
  error,
  searchQuery,
  filters,
  selectedId,
  selectedDetail,
  detailLoading,
  detailError,
  showTrayecto,
  trayectoDias,
  trayectoLoading,
  trayectoError,
  resumen,
  fechaCorte,
  onChangeFilters,
  onResetFilters,
  onSelectContract,
  onLoadTrayecto,
  onHideTrayecto,
  onGestionSaved,
  onRetry,
}: AgendaViewProps) {
  const visibleItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (filters.prioridad && item.prioridad !== filters.prioridad) return false;
      if (filters.tab === "prioridad_alta" && !filters.prioridad) {
        if (item.prioridad !== "ALTA" && !item.en_top_20) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (filters.sortBy === "prioridad") {
        const diffPrio =
          (PRIORIDAD_RANK[b.prioridad] ?? 0) - (PRIORIDAD_RANK[a.prioridad] ?? 0);
        if (diffPrio !== 0) return diffPrio;
      }
      return (b.probabilidad_atraso ?? -1) - (a.probabilidad_atraso ?? -1);
    });
  }, [items, filters.prioridad, filters.tab, filters.sortBy]);

  const hasActiveFilters =
    filters.carril !== "" ||
    filters.prioridad !== "" ||
    filters.franja !== "" ||
    filters.canal !== "" ||
    filters.soloInvisible ||
    searchQuery.trim() !== "" ||
    filters.tab !== "prioridad_alta";

  function handleTabClick(tab: AgendaTab) {
    onChangeFilters({
      ...filters,
      tab,
      franja:
        tab === "08:00-11:00" ||
        tab === "11:00-14:00" ||
        tab === "14:00-17:00" ||
        tab === "17:00-19:00"
          ? tab
          : "",
      canal: tab === "solo_whatsapp" ? "WHATSAPP_CORTO_1_DIGITO" : "",
      prioridad: tab === "prioridad_alta" ? "" : filters.prioridad,
    });
  }

  const esc = resumen?.escudo_antifriccion;
  const totalProtegidos =
    esc &&
    esc.contratos_prepagado_total !== null &&
    esc.contratos_prepagado_parcial_sem45 !== null &&
    esc.contratos_silencio_gps_tecnico !== null
      ? esc.contratos_prepagado_total +
        esc.contratos_prepagado_parcial_sem45 +
        esc.contratos_silencio_gps_tecnico
      : null;

  return (
    <section aria-label="Agenda de trabajo">
      <div className="page-header">
        <div>
          <h1 className="page-title">Agenda de trabajo</h1>
          <p className="page-subtitle">
            Selecciona un contrato abajo para inspeccionar su actividad, franja histórica y guion de contacto a la derecha.
          </p>
        </div>

        <div
          className="badge badge-blue"
          style={{ padding: "6px 12px", fontSize: 12, whiteSpace: "normal", maxWidth: "100%" }}
        >
          <Clock size={14} />
          Franja histórica sugerida · corte {fechaCorte} (no es tiempo real)
        </div>
      </div>

      <div className="workspace-split">
        {/* Columna central: Filtros rápidos accionables -> Lista priorizada -> Detalle visual */}
        <div className="workspace-main">
          <div className="kpi-row-3">
            <button
              type="button"
              className={`card kpi-mini ${filters.tab === "prioridad_alta" && !filters.soloInvisible ? "active" : ""}`}
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  tab: "prioridad_alta",
                  soloInvisible: false,
                  franja: "",
                  canal: "",
                })
              }
            >
              <div className="kpi-icon-box">
                <Users size={18} />
              </div>
              <div>
                <div className="kv-label">Por atender (Top 20%)</div>
                <div style={{ fontSize: 19, fontWeight: 700 }}>
                  {resumen?.contratos_top_20 ?? "Sin dato"}
                </div>
              </div>
            </button>

            <button
              type="button"
              className={`card kpi-mini ${filters.soloInvisible ? "active" : ""}`}
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  tab: "prioridad_alta",
                  soloInvisible: !filters.soloInvisible,
                  franja: "",
                  canal: "",
                })
              }
            >
              <div className="kpi-icon-box">
                <Sparkles size={18} />
              </div>
              <div>
                <div className="kv-label">Solo alerta GPS</div>
                <div style={{ fontSize: 19, fontWeight: 700 }}>
                  {resumen?.alertas_invisibles_gps ?? "Pendiente GPS"}
                </div>
              </div>
            </button>

            <button
              type="button"
              className={`card kpi-mini ${filters.tab === "escudo" ? "active" : ""}`}
              onClick={() => handleTabClick("escudo")}
            >
              <div
                className="kpi-icon-box"
                style={{ backgroundColor: "var(--success-bg)", color: "var(--success-text)" }}
              >
                <Shield size={18} />
              </div>
              <div>
                <div className="kv-label">Protegidos (No cobrar)</div>
                <div style={{ fontSize: 19, fontWeight: 700 }}>
                  {totalProtegidos ?? "Sin dato"}
                </div>
              </div>
            </button>
          </div>

          {/* Vistas rápidas */}
          <div className="tabs-row" role="tablist" aria-label="Vistas rápidas de agenda">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={filters.tab === t.id}
                className={`tab-pill ${filters.tab === t.id ? "active" : ""}`}
                onClick={() => handleTabClick(t.id)}
              >
                {t.id === "escudo" && (
                  <Shield size={12} style={{ marginRight: 5, verticalAlign: "-2px" }} />
                )}
                {t.label}
              </button>
            ))}
          </div>

          {/* Filtros combinables */}
          <div className="card filters-bar">
            {filters.tab !== "escudo" && (
              <>
                <select
                  className="select filter-select"
                  aria-label="Filtrar por carril"
                  value={filters.carril}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, carril: e.target.value })
                  }
                >
                  <option value="">Todos los carriles</option>
                  <option value="SALUD_ACTIVO">Salud del Activo</option>
                  <option value="ESTRES_FLUJO">Estrés de Flujo</option>
                  <option value="TELEMETRIA_CONTROL">Telemetría y Control</option>
                </select>

                <select
                  className="select filter-select"
                  aria-label="Filtrar por prioridad"
                  value={filters.prioridad}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, prioridad: e.target.value })
                  }
                >
                  <option value="">Todas las prioridades</option>
                  <option value="ALTA">Prioridad alta</option>
                  <option value="MEDIA">Prioridad media</option>
                  <option value="BAJA">Prioridad baja</option>
                </select>

                <select
                  className="select filter-select"
                  aria-label="Filtrar por franja histórica"
                  value={filters.franja}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, franja: e.target.value })
                  }
                >
                  <option value="">Todas las franjas</option>
                  <option value="08:00-11:00">08:00–11:00</option>
                  <option value="11:00-14:00">11:00–14:00</option>
                  <option value="14:00-17:00">14:00–17:00</option>
                  <option value="17:00-19:00">17:00–19:00</option>
                  <option value="SIN_VENTANA_CONFIABLE">Sin ventana confiable</option>
                </select>

                <select
                  className="select filter-select"
                  aria-label="Filtrar por canal"
                  value={filters.canal}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, canal: e.target.value })
                  }
                >
                  <option value="">Todos los canales</option>
                  <option value="LLAMADA_PREVENTIVA">Llamada preventiva</option>
                  <option value="WHATSAPP_CORTO_1_DIGITO">WhatsApp corto</option>
                </select>

                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    fontSize: 12.5,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={filters.soloInvisible}
                    onChange={(e) =>
                      onChangeFilters({ ...filters, soloInvisible: e.target.checked })
                    }
                  />
                  <span>Solo alerta GPS</span>
                </label>
              </>
            )}

            <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
              <ArrowUpDown size={14} color="var(--text-muted)" />
              <select
                className="select filter-select"
                aria-label="Ordenar por"
                value={filters.sortBy}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    sortBy: e.target.value as "probabilidad" | "prioridad",
                  })
                }
              >
                <option value="probabilidad">Ordenar: Probabilidad</option>
                <option value="prioridad">Ordenar: Prioridad</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onResetFilters}
                >
                  <FilterX size={13} />
                  Limpiar
                </button>
              )}
            </div>
          </div>

          {filters.tab === "escudo" && (
            <div className="alert-banner info">
              <Shield size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span style={{ fontSize: 13 }}>
                <strong>Escudo Anti-Fricción:</strong> contratos protegidos por pago adelantado (total o solo semana 45) o falla técnica GPS al día.
              </span>
            </div>
          )}

          {loading && (
            <div className="card" style={{ padding: 28, textAlign: "center" }}>
              <Loader2 size={22} color="var(--gosti-blue)" />
              <p style={{ margin: "8px 0 0", color: "var(--text-secondary)" }}>
                Cargando contratos priorizados...
              </p>
            </div>
          )}

          {!loading && error && (
            <div
              className="alert-banner danger"
              role="alert"
              style={{ justifyContent: "space-between", alignItems: "center" }}
            >
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <AlertCircle size={17} />
                <span>{error}</span>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
                Reintentar
              </button>
            </div>
          )}

          {!loading && !error && visibleItems.length === 0 && (
            <div className="card" style={{ padding: 28, textAlign: "center" }}>
              <p style={{ margin: 0, fontWeight: 600 }}>
                No hay contratos que coincidan con estos filtros.
              </p>
              <p style={{ margin: "6px 0 12px", color: "var(--text-secondary)", fontSize: 13 }}>
                Prueba borrando los filtros activos o cambiando de vista.
              </p>
              {hasActiveFilters && (
                <button type="button" className="btn btn-secondary" onClick={onResetFilters}>
                  Restablecer filtros
                </button>
              )}
            </div>
          )}

          {!loading && !error && visibleItems.length > 0 && (
            <>
              <div className="card table-wrap">
                <table className="agenda-table">
                  <thead>
                    <tr>
                      <th>Cliente / Unidad</th>
                      <th>Riesgo</th>
                      <th>Prioridad</th>
                      <th>Carril y situación</th>
                      <th>Contacto sugerido</th>
                      <th>Gestión</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleItems.map((c) => {
                      const isSelected = c.id_contrato === selectedId;
                      return (
                        <tr
                          key={c.id_contrato}
                          className={`agenda-row ${isSelected ? "selected" : ""}`}
                          onClick={() => onSelectContract(c.id_contrato)}
                        >
                          <td>
                            <div style={{ fontWeight: 700 }}>{c.id_contrato}</div>
                            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                              {c.codigo_unidad}
                              {c.alerta_invisible_gps ? " · GPS" : ""}
                            </div>
                          </td>
                          <td style={{ fontWeight: 700 }}>
                            {formatPercent(c.probabilidad_atraso, 0, "N/D")}
                          </td>
                          <td>
                            <span className={`badge ${prioridadBadgeClass(c.prioridad)}`}>
                              {c.prioridad}
                            </span>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{formatCarril(c.carril_triage)}</div>
                            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                              {formatArquetipo(c.arquetipo_id, c.arquetipo_etiqueta)}
                            </div>
                          </td>
                          <td>
                            <div>{formatCanal(c.contacto_optimo?.canal_sugerido)}</div>
                            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                              {formatFranja(c.contacto_optimo?.franja_horaria)}
                            </div>
                          </td>
                          <td>
                            <span
                              className={`badge ${gestionBadgeClass(
                                c.gestion_humana?.estado
                              )}`}
                            >
                              {formatEstadoGestion(c.gestion_humana?.estado)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mobile-cards">
                {visibleItems.map((c) => (
                  <button
                    key={c.id_contrato}
                    type="button"
                    className="card"
                    onClick={() => onSelectContract(c.id_contrato)}
                    style={{
                      padding: 12,
                      textAlign: "left",
                      borderColor:
                        c.id_contrato === selectedId
                          ? "var(--gosti-blue)"
                          : "var(--gosti-border)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 4,
                      }}
                    >
                      <strong>
                        {c.id_contrato} · {c.codigo_unidad}
                      </strong>
                      <span className={`badge ${prioridadBadgeClass(c.prioridad)}`}>
                        {formatPercent(c.probabilidad_atraso, 0, "N/D")} · {c.prioridad}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {formatCarril(c.carril_triage)} —{" "}
                      {formatArquetipo(c.arquetipo_id, c.arquetipo_etiqueta)}
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <span className="badge badge-blue">
                        {formatCanal(c.contacto_optimo?.canal_sugerido)}
                      </span>
                      <span className="badge badge-neutral">
                        {formatFranja(c.contacto_optimo?.franja_horaria)}
                      </span>
                      <span
                        className={`badge ${gestionBadgeClass(c.gestion_humana?.estado)}`}
                      >
                        {formatEstadoGestion(c.gestion_humana?.estado)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {/* Detalle operativo y recorrido histórico del contrato seleccionado */}
          <ClientVisualStage
            detalle={selectedDetail}
            loading={detailLoading}
            error={detailError}
            fechaCorte={fechaCorte}
            showTrayecto={showTrayecto}
            trayectoDias={trayectoDias}
            trayectoLoading={trayectoLoading}
            trayectoError={trayectoError}
            onLoadTrayecto={onLoadTrayecto}
            onHideTrayecto={onHideTrayecto}
          />
        </div>

        {/* Columna derecha: Tarjeta azul Gosti + Motivos + CRM/Guion + Gestión */}
        <ClientActionRail
          detalle={selectedDetail}
          onGestionSaved={onGestionSaved}
        />
      </div>
    </section>
  );
}
