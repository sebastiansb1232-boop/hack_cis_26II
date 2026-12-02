import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUpDown,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Compass,
  FilterX,
  HelpCircle,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Users,
  X,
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
  formatSeveridad,
} from "../utils/formatters";
import { ClientActionRail } from "./ClientActionRail";
import { InfoTooltip } from "./InfoTooltip";

export type AgendaTab = "por_gestionar" | "para_luego" | "protegidos";

export interface AgendaFiltersState {
  tab: AgendaTab;
  carril: string;
  prioridad: string;
  franja: string;
  canal: string;
  soloInvisible: boolean;
  sortBy: "probabilidad" | "prioridad" | "contactabilidad";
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
  isMockMode: boolean;
  savedForLater: string[];
  operatorName: string;
  onChangeFilters: (next: AgendaFiltersState) => void;
  onResetFilters: () => void;
  onSelectContract: (id: string | null) => void;
  onToggleSaveForLater: (idContrato: string) => void;
  onOpenAyuda: () => void;
  onStartTour?: () => void;
  onLoadTrayecto: (dias: 7 | 14) => void;
  onGestionSaved: (idContrato: string, gestion: GestionHumana) => void;
  onRetry: () => void;
}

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

function laneDotClass(carril: string, protegido: boolean): string {
  if (protegido) return "lane-escudo";
  if (carril === "SALUD_ACTIVO") return "lane-salud";
  if (carril === "ESTRES_FLUJO") return "lane-estres";
  return "lane-telemetria";
}

function getContactSemaforoBadge(c: AlertaContrato): {
  cls: string;
  label: string;
  rank: number;
} {
  const co = c.contacto_optimo;
  if (c.protegido || co?.canal_sugerido === "NO_CONTACTAR_COBRANZA") {
    return { cls: "badge-success", label: "Protegido", rank: 0 };
  }
  if (
    !co ||
    c.estado_gps === "SIN_SENAL" ||
    co.confianza_ventana === "SIN_VENTANA_CONFIABLE" ||
    co.franja_horaria === "SIN_VENTANA_CONFIABLE"
  ) {
    return { cls: "badge-neutral", label: "Sin ventana GPS", rank: 1 };
  }
  if (co.canal_sugerido === "LLAMADA_PREVENTIVA" && co.nivel_friccion_vial !== "ALTA") {
    return { cls: "badge-success", label: "Baja fricción", rank: 3 };
  }
  return { cls: "badge-warn", label: "Alta fricción", rank: 2 };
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
  isMockMode,
  savedForLater,
  operatorName,
  onChangeFilters,
  onResetFilters,
  onSelectContract,
  onToggleSaveForLater,
  onOpenAyuda,
  onStartTour,
  onLoadTrayecto,
  onGestionSaved,
  onRetry,
}: AgendaViewProps) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 25 | 50>(10);
  const [inspectedContract, setInspectedContract] = useState<AlertaContrato | null>(null);
  const closeFloatBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastLupitaTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!inspectedContract) return;
    closeFloatBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInspectedContract(null);
        lastLupitaTriggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [inspectedContract]);

  function closeInspectedModal() {
    setInspectedContract(null);
    lastLupitaTriggerRef.current?.focus();
  }

  const visibleItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (filters.tab === "para_luego" && !savedForLater.includes(item.id_contrato)) {
        return false;
      }
      if (filters.prioridad && item.prioridad !== filters.prioridad) return false;
      if (filters.tab === "por_gestionar" && !filters.prioridad) {
        if (item.prioridad !== "ALTA" && !item.en_top_20) return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (filters.sortBy === "contactabilidad") {
        const diffSem =
          getContactSemaforoBadge(b).rank - getContactSemaforoBadge(a).rank;
        if (diffSem !== 0) return diffSem;
      } else if (filters.sortBy === "prioridad") {
        const diffPrio =
          (PRIORIDAD_RANK[b.prioridad] ?? 0) - (PRIORIDAD_RANK[a.prioridad] ?? 0);
        if (diffPrio !== 0) return diffPrio;
      }
      return (b.probabilidad_atraso ?? -1) - (a.probabilidad_atraso ?? -1);
    });
  }, [items, filters.prioridad, filters.tab, filters.sortBy, savedForLater]);

  useEffect(() => {
    setPage(1);
  }, [filters, searchQuery, pageSize]);

  useEffect(() => {
    if (loading || error) return;
    if (visibleItems.length === 0) {
      if (selectedId !== null) onSelectContract(null);
      return;
    }
    if (!selectedId || !visibleItems.some((item) => item.id_contrato === selectedId)) {
      onSelectContract(visibleItems[0].id_contrato);
    }
  }, [loading, error, visibleItems, selectedId, onSelectContract]);

  const totalItems = visibleItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedItems = useMemo(
    () => visibleItems.slice(startIdx, startIdx + pageSize),
    [visibleItems, startIdx, pageSize]
  );

  const hasNext = safePage < totalPages;
  const hasPrev = safePage > 1;

  const hasActiveFilters =
    filters.carril !== "" ||
    filters.prioridad !== "" ||
    filters.franja !== "" ||
    filters.canal !== "" ||
    filters.soloInvisible ||
    searchQuery.trim() !== "" ||
    filters.tab !== "por_gestionar";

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
      <div className="page-header" style={{ alignItems: "center", marginBottom: 10 }}>
        <h1 className="page-title">Agenda de trabajo</h1>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onRetry}
            disabled={loading}
            style={{ fontSize: 12.5 }}
          >
            <RefreshCw
              size={13}
              className={loading ? "icon-spin" : undefined}
              aria-hidden="true"
            />
            <span>{loading ? "Actualizando..." : "Actualizar"}</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onOpenAyuda}
            style={{ fontSize: 12.5 }}
          >
            <HelpCircle size={14} aria-hidden="true" />
            <span>¿Cómo se prioriza?</span>
          </button>

          {onStartTour && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onStartTour}
              style={{ fontSize: 12.5 }}
            >
              <Compass size={14} aria-hidden="true" />
              <span>Tour guiado</span>
            </button>
          )}
        </div>
      </div>

      <div className="workspace-split">
        {/* Parte 1: 3 bandejas claras -> Filtros combinables -> Cola priorizada */}
        <div className="workspace-main">
          <div data-tour="bandejas" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="triage-strip" role="tablist" aria-label="Bandejas de trabajo">
            <button
              id="tab-por-gestionar"
              type="button"
              role="tab"
              aria-controls="agenda-list-panel"
              aria-selected={filters.tab === "por_gestionar"}
              className={`triage-chip ${filters.tab === "por_gestionar" ? "active" : ""}`}
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  tab: "por_gestionar",
                  prioridad: "",
                })
              }
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <Users size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>Por gestionar</span>
              </span>
              <span className="triage-chip-count">
                {resumen?.contratos_top_20 != null
                  ? `${resumen.contratos_top_20} contratos`
                  : "—"}
              </span>
            </button>

            <button
              id="tab-para-luego"
              type="button"
              role="tab"
              aria-controls="agenda-list-panel"
              aria-selected={filters.tab === "para_luego"}
              className={`triage-chip ${filters.tab === "para_luego" ? "active" : ""}`}
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  tab: "para_luego",
                })
              }
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <Bookmark size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>Para luego</span>
              </span>
              <span className="triage-chip-count">
                {savedForLater.length}{" "}
                {savedForLater.length === 1 ? "contrato" : "contratos"}
              </span>
            </button>

            <button
              id="tab-protegidos"
              type="button"
              role="tab"
              aria-controls="agenda-list-panel"
              aria-selected={filters.tab === "protegidos"}
              className={`triage-chip ${filters.tab === "protegidos" ? "active" : ""}`}
              onClick={() =>
                onChangeFilters({
                  ...filters,
                  tab: "protegidos",
                  soloInvisible: false,
                  canal: "",
                  franja: "",
                  prioridad: "",
                })
              }
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                <Shield size={14} style={{ flexShrink: 0 }} aria-hidden="true" />
                <span>Protegidos</span>
              </span>
              <span className="triage-chip-count">
                {totalProtegidos != null ? `${totalProtegidos} contratos` : "—"}
              </span>
            </button>
          </div>

          {/* Barra única de filtros sin duplicados */}
          <div className="card filters-bar">
            {filters.tab !== "protegidos" && (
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

                <select
                  className="select filter-select"
                  aria-label="Filtrar por franja de tu turno"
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
                  <option value="SIN_VENTANA_CONFIABLE">Sin ventana</option>
                </select>

                <button
                  type="button"
                  aria-pressed={filters.soloInvisible}
                  className={`tab-pill ${filters.soloInvisible ? "active" : ""}`}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    padding: "5px 10px",
                    fontSize: 12,
                  }}
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      soloInvisible: !filters.soloInvisible,
                    })
                  }
                >
                  <Sparkles size={12} />
                  <span>Solo alerta GPS</span>
                  {typeof resumen?.alertas_invisibles_gps === "number" && (
                    <span className="tabular-nums">({resumen.alertas_invisibles_gps})</span>
                  )}
                </button>
              </>
            )}

            <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}>
              <ArrowUpDown size={13} color="var(--text-muted)" />
              <select
                className="select filter-select"
                aria-label="Ordenar por"
                value={filters.sortBy}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    sortBy: e.target.value as
                      | "probabilidad"
                      | "prioridad"
                      | "contactabilidad",
                  })
                }
              >
                <option value="probabilidad">Orden: Mayor riesgo</option>
                <option value="contactabilidad">Orden: Mejor contactabilidad</option>
                <option value="prioridad">Orden: Prioridad</option>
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
          </div>

          {filters.tab === "protegidos" && (
            <div className="alert-banner info">
              <Shield size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span style={{ fontSize: 13 }}>
                <strong>Escudo Anti-Fricción:</strong> contratos protegidos por pago adelantado o soporte técnico GPS al día.
              </span>
            </div>
          )}

          <div
            id="agenda-list-panel"
            data-tour="cola"
            role="tabpanel"
            aria-labelledby={`tab-${filters.tab.replace("_", "-")}`}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
          {loading && (
            <div className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-secondary)", fontSize: 13 }}>
                <Loader2 size={18} color="var(--gosti-blue)" className="icon-spin" aria-hidden="true" />
                <span>Cargando contratos priorizados...</span>
              </div>
              {[0, 1, 2, 3].map((rowIdx) => (
                <div
                  key={rowIdx}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1.2fr 0.6fr 0.7fr 1.4fr 1.2fr 0.8fr",
                    gap: 10,
                    alignItems: "center",
                    paddingTop: 6,
                    borderTop: "1px solid var(--gosti-border)",
                  }}
                >
                  <div className="skeleton-line" style={{ width: "80%" }} />
                  <div className="skeleton-line" style={{ width: "50%" }} />
                  <div className="skeleton-line" style={{ width: "65%" }} />
                  <div className="skeleton-line" style={{ width: "85%" }} />
                  <div className="skeleton-line" style={{ width: "75%" }} />
                  <div className="skeleton-line" style={{ width: "60%" }} />
                </div>
              ))}
            </div>
          )}

          {!loading && error && (
            <div
              className="alert-banner danger"
              role="alert"
              style={{ justifyContent: "space-between", alignItems: "center" }}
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

          {!loading && !error && visibleItems.length === 0 && (
            <div className="card" style={{ padding: 28, textAlign: "center" }}>
              <p style={{ margin: 0, fontWeight: 600 }}>
                {filters.tab === "para_luego"
                  ? "Aún no has guardado contratos para contactar luego."
                  : "No hay contratos que coincidan con estos filtros."}
              </p>
              <p style={{ margin: "6px 0 12px", color: "var(--text-secondary)", fontSize: 13 }}>
                {filters.tab === "para_luego"
                  ? "Usa el botón «Guardar para luego» en el expediente del contrato para retomar el contacto en su mejor franja."
                  : "Prueba borrando los filtros activos o cambiando de vista."}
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
              <div className="card table-wrap agenda-table-scroll">
                <table className="agenda-table">
                  <thead>
                    <tr>
                      <th scope="col">Cliente / Unidad</th>
                      <th scope="col">Riesgo</th>
                      <th scope="col">Prioridad</th>
                      <th scope="col">Carril y situación</th>
                      <th scope="col">Contacto sugerido</th>
                      <th scope="col">Gestión</th>
                      <th scope="col" style={{ width: 46, textAlign: "center" }}>
                        <span className="sr-only">Ver semáforo del cliente</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedItems.map((c) => {
                      const isSelected = c.id_contrato === selectedId;
                      const semaforo = getContactSemaforoBadge(c);
                      return (
                        <tr
                          key={c.id_contrato}
                          tabIndex={0}
                          aria-selected={isSelected}
                          aria-label={`Contrato ${c.id_contrato}, unidad ${c.codigo_unidad}, riesgo ${formatPercent(c.probabilidad_atraso, 0, "N/D")}`}
                          className={`agenda-row ${isSelected ? "selected" : ""}`}
                          onClick={() => onSelectContract(c.id_contrato)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              onSelectContract(c.id_contrato);
                            }
                          }}
                        >
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span style={{ fontWeight: 700 }}>{c.id_contrato}</span>
                              {savedForLater.includes(c.id_contrato) && (
                                <Bookmark
                                  size={12}
                                  color="var(--gosti-blue)"
                                  aria-label="Guardado para luego"
                                />
                              )}
                              {c.alerta_invisible_gps && (
                                <span
                                  className="badge badge-blue"
                                  style={{ fontSize: 10.5, padding: "1px 6px" }}
                                  title="Cliente al día en pagos con alerta operativa GPS"
                                >
                                  Alerta GPS
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                              {c.codigo_unidad}
                            </div>
                          </td>
                          <td className="tabular-nums" style={{ fontWeight: 700 }}>
                            {formatPercent(c.probabilidad_atraso, 0, "N/D")}
                          </td>
                          <td>
                            <span className={`badge ${prioridadBadgeClass(c.prioridad)}`}>
                              {c.prioridad}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
                              <span
                                className={`lane-dot ${laneDotClass(c.carril_triage, c.protegido)}`}
                                aria-hidden="true"
                              />
                              <span>{formatCarril(c.carril_triage)}</span>
                            </div>
                            <div style={{ fontSize: 12, color: "var(--text-secondary)", paddingLeft: 14 }}>
                              {formatArquetipo(c.arquetipo_id, c.arquetipo_etiqueta)}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span>{formatCanal(c.contacto_optimo?.canal_sugerido)}</span>
                              <span
                                className={`badge ${semaforo.cls}`}
                                style={{ fontSize: 10.5, padding: "1px 6px" }}
                              >
                                {semaforo.label}
                              </span>
                            </div>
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
                          <td style={{ textAlign: "center" }}>
                            <button
                              type="button"
                              className="agenda-lupita-btn"
                              aria-label={`Ver semáforo de ${c.id_contrato}`}
                              title="Ver semáforo del cliente"
                              onClick={(e) => {
                                e.stopPropagation();
                                lastLupitaTriggerRef.current = e.currentTarget;
                                setInspectedContract(c);
                              }}
                              onKeyDown={(e) => e.stopPropagation()}
                            >
                              <Search size={14} aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mobile-cards">
                {pagedItems.map((c) => {
                  const semaforo = getContactSemaforoBadge(c);
                  const isSelected = c.id_contrato === selectedId;
                  return (
                  <div
                    key={c.id_contrato}
                    className={`card mobile-card-btn ${isSelected ? "selected" : ""}`}
                    style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onSelectContract(c.id_contrato)}
                        style={{
                          background: "transparent",
                          border: "none",
                          padding: 0,
                          textAlign: "left",
                          color: "inherit",
                          flex: 1,
                          minWidth: 0,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong>
                            {c.id_contrato} · {c.codigo_unidad}
                          </strong>
                          <span className={`badge tabular-nums ${prioridadBadgeClass(c.prioridad)}`}>
                            {formatPercent(c.probabilidad_atraso, 0, "N/D")} · {c.prioridad}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="agenda-lupita-btn"
                        aria-label={`Ver semáforo de ${c.id_contrato}`}
                        title="Ver semáforo del cliente"
                        onClick={(e) => {
                          lastLupitaTriggerRef.current = e.currentTarget;
                          setInspectedContract(c);
                        }}
                      >
                        <Search size={14} aria-hidden="true" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectContract(c.id_contrato)}
                      style={{
                        background: "transparent",
                        border: "none",
                        padding: 0,
                        textAlign: "left",
                        color: "inherit",
                        width: "100%",
                      }}
                    >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: 12.5,
                        color: "var(--text-secondary)",
                        marginBottom: 6,
                      }}
                    >
                      <span
                        className={`lane-dot ${laneDotClass(c.carril_triage, c.protegido)}`}
                        aria-hidden="true"
                      />
                      <span>
                        {formatCarril(c.carril_triage)} —{" "}
                        {formatArquetipo(c.arquetipo_id, c.arquetipo_etiqueta)}
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {c.alerta_invisible_gps && (
                        <span className="badge badge-blue">Alerta GPS</span>
                      )}
                      <span className={`badge ${semaforo.cls}`}>{semaforo.label}</span>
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
                  </div>
                  );
                })}
              </div>

              <div className="card table-pagination" aria-label="Paginación de contratos">
                <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                  <span className="tabular-nums" aria-live="polite">
                    Mostrando{" "}
                    <strong>
                      {startIdx + 1}–{Math.min(startIdx + pageSize, totalItems)}
                    </strong>{" "}
                    de <strong>{totalItems}</strong>
                  </span>
                  {isMockMode &&
                    filters.tab === "por_gestionar" &&
                    typeof resumen?.contratos_top_20 === "number" &&
                    totalItems < resumen.contratos_top_20 && (
                      <InfoTooltip
                        align="left"
                        title="Muestra de demostración"
                        text={`En modo demostración se muestran ${totalItems} casos sintéticos representativos. Al cargar los archivos reales en data/serving/ podrás paginar los ${resumen.contratos_top_20} contratos del Top 20%.`}
                      />
                    )}
                </div>

                <div className="table-pagination-controls">
                  <select
                    className="select filter-select"
                    aria-label="Filas por página"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value) as 10 | 25 | 50)}
                  >
                    <option value={10}>10 / pág.</option>
                    <option value={25}>25 / pág.</option>
                    <option value={50}>50 / pág.</option>
                  </select>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!hasPrev}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} />
                    <span>Anterior</span>
                  </button>

                  <span className="tabular-nums" style={{ padding: "0 4px", fontWeight: 600 }}>
                    Página {safePage} de {totalPages}
                  </span>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={!hasNext}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <span>Siguiente</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </>
          )}
          </div>
        </div>

        {/* Columna derecha con pestañas: Gestionar | Actividad y Mapa | CRM y Motivos */}
        <ClientActionRail
          detalle={selectedDetail}
          detailLoading={detailLoading}
          detailError={detailError}
          fechaCorte={fechaCorte}
          operatorName={operatorName}
          isSavedForLater={
            selectedDetail ? savedForLater.includes(selectedDetail.id_contrato) : false
          }
          showTrayecto={showTrayecto}
          trayectoDias={trayectoDias}
          trayectoLoading={trayectoLoading}
          trayectoError={trayectoError}
          onToggleSaveForLater={onToggleSaveForLater}
          onLoadTrayecto={onLoadTrayecto}
          onGestionSaved={onGestionSaved}
        />
      </div>

      {inspectedContract && (() => {
        const sev = formatSeveridad(
          inspectedContract.nivel_severidad,
          inspectedContract.probabilidad_atraso
        );
        const sem = getContactSemaforoBadge(inspectedContract);
        const co = inspectedContract.contacto_optimo;
        const pulso = inspectedContract.pulso_operativo;
        const rp = inspectedContract.resumen_pagos;
        const res = inspectedContract.resiliencia;
        const mainMotivo = inspectedContract.motivos_negocio?.[0] ?? null;
        const gpsResumen =
          inspectedContract.estado_gps === "SIN_SENAL"
            ? "Sin señal GPS"
            : typeof pulso?.variacion_km_pct === "number"
            ? `${pulso.variacion_km_pct > 0 ? "+" : ""}${pulso.variacion_km_pct.toFixed(1)}%`
            : "Pendiente GPS";
        const gpsLectura =
          inspectedContract.estado_gps === "SIN_SENAL"
            ? "No asumir inactividad"
            : typeof pulso?.variacion_km_pct === "number"
            ? pulso.variacion_km_pct <= -30
              ? "Caída fuerte"
              : pulso.variacion_km_pct <= -15
              ? "Baja moderada"
              : "Operación estable"
            : "Sin dato";

        const atrasoUlt = rp?.atraso_ultima_cuota_dias;
        const historialRows: Array<{ label: string; value: string; status: string; tone?: string }> = [
          {
            label: "Cuotas pagadas",
            value: typeof res?.cuotas_pagadas === "number" ? String(res.cuotas_pagadas) : "Sin dato",
            status: inspectedContract.tramo_antiguedad || "—",
          },
          {
            label: "Racha puntual",
            value:
              typeof rp?.racha_puntual_semanas === "number"
                ? `${rp.racha_puntual_semanas} sem`
                : "Sin dato",
            status:
              typeof rp?.racha_puntual_semanas === "number" && rp.racha_puntual_semanas >= 4
                ? "Consistente"
                : "Intermitente",
          },
          {
            label: "Último atraso",
            value: typeof atrasoUlt === "number" ? `${atrasoUlt} d` : "Sin dato",
            status:
              typeof atrasoUlt !== "number"
                ? "Sin dato"
                : atrasoUlt >= 7
                ? "Mora ≥ 7d"
                : atrasoUlt > 0
                ? "Atraso leve"
                : "Puntual",
            tone:
              typeof atrasoUlt === "number"
                ? atrasoUlt >= 7
                  ? "var(--danger-text)"
                  : atrasoUlt > 0
                  ? "var(--warn-text)"
                  : "var(--success-text)"
                : undefined,
          },
          {
            label: "Fraccionadas (30d) / Parciales",
            value: `${rp?.cuotas_fraccionadas_30d ?? "—"} / ${rp?.pagos_parciales_ultima_cuota ?? "—"}`,
            status:
              (rp?.cuotas_fraccionadas_30d ?? 0) > 0 || (rp?.pagos_parciales_ultima_cuota ?? 0) > 1
                ? "Pago fragmentado"
                : "Pago único",
          },
          {
            label: "Acuerdos cumplidos",
            value:
              typeof res?.acuerdos_completados === "number"
                ? String(res.acuerdos_completados)
                : "Sin dato",
            status:
              typeof res?.acuerdos_completados === "number" && res.acuerdos_completados > 0
                ? "Cumple acuerdos"
                : "Sin historial",
          },
          {
            label: "Pulso GPS (7d vs 30d)",
            value: gpsResumen,
            status: gpsLectura,
          },
        ];
        const crmElegibilidad =
          sev.nivel === "VERDE"
            ? "Apto para renovación y beneficios regulares en CRM."
            : sev.nivel === "AMBAR"
            ? "Preventivo: cuidar retención y validar beneficios en CRM."
            : sev.nivel === "NARANJA"
            ? "Evaluar acuerdo temprano o soporte técnico antes de restringir."
            : "Condicionar nuevos beneficios en CRM y priorizar rescate.";

        return (
          <div
            className="semaforo-float-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="semaforo-float-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                closeInspectedModal();
              }
            }}
          >
            <div className="card semaforo-float-card">
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: 10,
                }}
              >
                <div>
                  <div className="section-eyebrow">Severidad operativa · Scoring interno</div>
                  <h2
                    id="semaforo-float-title"
                    style={{ margin: "2px 0 0", fontSize: 16, fontWeight: 700 }}
                  >
                    {inspectedContract.id_contrato} · {inspectedContract.codigo_unidad}
                  </h2>
                </div>
                <button
                  ref={closeFloatBtnRef}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-label="Cerrar tarjeta de severidad"
                  onClick={closeInspectedModal}
                  style={{ padding: 5, minHeight: 32 }}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>

              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "var(--radius-sm)",
                  backgroundColor: "var(--gosti-surface-subtle)",
                  border: "1px solid var(--gosti-border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <span className={`sev-badge ${sev.toneClass}`}>
                    <span className="sev-square" aria-hidden="true" />
                    <span>{sev.etiqueta}</span>
                  </span>
                  <span className="tabular-nums" style={{ fontSize: 13, fontWeight: 700 }}>
                    Riesgo estimado: {formatPercent(inspectedContract.probabilidad_atraso, 0, "N/D")}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                  {sev.descripcion}
                </div>
                {mainMotivo && (
                  <div style={{ fontSize: 12, color: "var(--text-primary)" }}>
                    <strong>Motivo clave:</strong> {mainMotivo}
                  </div>
                )}
                <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  <strong>Criterio CRM:</strong> {crmElegibilidad}
                </div>
              </div>

              {/* Tabla compacta de historial de pagos y comportamiento operativo */}
              <div
                style={{
                  borderRadius: "var(--radius-sm)",
                  border: "1px solid var(--gosti-border)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    padding: "6px 10px",
                    backgroundColor: "var(--gosti-surface-subtle)",
                    borderBottom: "1px solid var(--gosti-border)",
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                    color: "var(--text-secondary)",
                  }}
                >
                  Historial del conductor (pagos y operación)
                </div>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: 12,
                  }}
                >
                  <thead>
                    <tr
                      style={{
                        borderBottom: "1px solid var(--gosti-border)",
                        color: "var(--text-secondary)",
                        fontSize: 11,
                        textAlign: "left",
                      }}
                    >
                      <th scope="col" style={{ padding: "5px 10px", fontWeight: 600 }}>Indicador</th>
                      <th scope="col" style={{ padding: "5px 8px", fontWeight: 600 }}>Valor</th>
                      <th scope="col" style={{ padding: "5px 10px", fontWeight: 600, textAlign: "right" }}>Lectura</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historialRows.map((row) => (
                      <tr
                        key={row.label}
                        style={{ borderBottom: "1px solid var(--gosti-border)" }}
                      >
                        <td style={{ padding: "5px 10px", color: "var(--text-secondary)" }}>
                          {row.label}
                        </td>
                        <td
                          className="tabular-nums"
                          style={{
                            padding: "5px 8px",
                            fontWeight: 700,
                            color: row.tone ?? "var(--text-primary)",
                          }}
                        >
                          {row.value}
                        </td>
                        <td
                          style={{
                            padding: "5px 10px",
                            textAlign: "right",
                            color: row.tone ?? "var(--text-secondary)",
                            fontWeight: row.tone ? 600 : 400,
                          }}
                        >
                          {row.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                className={`semaforo-box ${
                  sem.cls === "badge-success"
                    ? "semaforo-verde"
                    : sem.cls === "badge-warn"
                    ? "semaforo-ambar"
                    : "semaforo-gris"
                }`}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontSize: 13 }}>
                    Contactabilidad (fricción vial): {sem.label}
                  </strong>
                  <span className="badge badge-neutral" style={{ fontSize: 11 }}>
                    {formatCanal(co?.canal_sugerido)}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, marginTop: 6, color: "var(--text-secondary)" }}>
                  Franja sugerida: <strong>{formatFranja(co?.franja_horaria)}</strong> · Pago habitual:{" "}
                  <strong>{co?.dia_habitual_pago || "Sin patrón claro"}</strong>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={closeInspectedModal}
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    onSelectContract(inspectedContract.id_contrato);
                    closeInspectedModal();
                  }}
                >
                  Seleccionar contrato
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
