import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  History,
  Info,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Phone,
  RotateCcw,
  Shield,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { ApiError, api, auth } from "../api/client";
import type {
  ContratoDetalle,
  EstadoGestion,
  GestionHumana,
} from "../types/api";
import {
  PROTECCION_META,
  formatArquetipo,
  formatCanal,
  formatCarril,
  formatEstadoGestion,
  formatEventoHumano,
  formatFranja,
  formatNumber,
  formatPercent,
  formatSeveridad,
  formatSignedPercent,
} from "../utils/formatters";
import { HistoricalRouteMap } from "./HistoricalRouteMap";
import { InfoTooltip } from "./InfoTooltip";

type RailTab = "gestionar" | "actividad" | "crm";

interface ClientActionRailProps {
  detalle: ContratoDetalle | null;
  detailLoading: boolean;
  detailError: string | null;
  fechaCorte: string;
  operatorName: string;
  isSavedForLater: boolean;
  showTrayecto: boolean;
  trayectoDias: 7 | 14;
  trayectoLoading: boolean;
  trayectoError: string | null;
  onToggleSaveForLater: (idContrato: string) => void;
  onLoadTrayecto: (dias: 7 | 14) => void;
  onGestionSaved: (idContrato: string, gestion: GestionHumana) => void;
}

const ESTADOS_GESTION: EstadoGestion[] = [
  "pendiente",
  "contactado",
  "ticket_tecnico",
  "reestructuracion",
  "devolucion_voluntaria",
  "descartado",
];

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

export function ClientActionRail({
  detalle,
  detailLoading,
  detailError,
  fechaCorte,
  operatorName,
  isSavedForLater,
  showTrayecto,
  trayectoDias,
  trayectoLoading,
  trayectoError,
  onToggleSaveForLater,
  onLoadTrayecto,
  onGestionSaved,
}: ClientActionRailProps) {
  const [activeTab, setActiveTab] = useState<RailTab>("gestionar");
  const [selectedScriptId, setSelectedScriptId] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiContext, setAiContext] = useState("");
  const [aiTono, setAiTono] = useState("Empático y preventivo");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [customSpeech, setCustomSpeech] = useState<string | null>(null);
  const [aiMeta, setAiMeta] = useState<{ origen: string; modelo: string } | null>(null);

  const [estado, setEstado] = useState<EstadoGestion>("contactado");
  const [opcionRescate, setOpcionRescate] = useState("");
  const [nota, setNota] = useState("");
  const [agente, setAgente] = useState(
    operatorName || auth.getUser() || "Gestor Cobranzas"
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const saveBtnRef = useRef<HTMLButtonElement | null>(null);
  const modalCancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasConfirmOpenRef = useRef(false);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (confirmOpen) {
      wasConfirmOpenRef.current = true;
      modalCancelBtnRef.current?.focus();
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" && !saving) {
          setConfirmOpen(false);
        }
      };
      document.addEventListener("keydown", onKeyDown);
      return () => document.removeEventListener("keydown", onKeyDown);
    }
    if (wasConfirmOpenRef.current) {
      wasConfirmOpenRef.current = false;
      saveBtnRef.current?.focus();
    }
  }, [confirmOpen, saving]);

  useEffect(() => {
    if (!detalle?.gestion_humana?.agente && operatorName) {
      setAgente(operatorName);
    }
  }, [operatorName, detalle?.id_contrato]);

  useEffect(() => {
    if (!detalle) return;
    setEstado(detalle.gestion_humana?.estado ?? "contactado");
    const firstOp =
      detalle.gestion_humana?.opcion_rescate ??
      detalle.opciones_rescate?.[0]?.id ??
      "";
    setOpcionRescate(firstOp);
    setSelectedScriptId(detalle.opciones_rescate?.[0]?.id ?? "");
    setNota(detalle.gestion_humana?.nota ?? "");
    if (detalle.gestion_humana?.agente) {
      setAgente(detalle.gestion_humana.agente);
    } else if (operatorName) {
      setAgente(operatorName);
    }
    setSuccessMsg(null);
    setErrorMsg(null);
    setAiPanelOpen(false);
    setAiContext("");
    setAiTono("Empático y preventivo");
    setAiError(null);
    setCustomSpeech(null);
    setAiMeta(null);
  }, [detalle?.id_contrato]);

  useEffect(() => {
    if (
      activeTab === "actividad" &&
      detalle?.id_contrato &&
      !detailLoading &&
      !showTrayecto &&
      !trayectoLoading &&
      !trayectoError
    ) {
      onLoadTrayecto(trayectoDias);
    }
  }, [
    activeTab,
    detalle?.id_contrato,
    detailLoading,
    showTrayecto,
    trayectoLoading,
    trayectoError,
    trayectoDias,
  ]);

  async function handleCopy(id: string, text: string) {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopyError(false);
      setCopiedId(id);
      copyTimerRef.current = window.setTimeout(
        () => setCopiedId((curr) => (curr === id ? null : curr)),
        2000
      );
    } catch {
      setCopiedId(null);
      setCopyError(true);
      copyTimerRef.current = window.setTimeout(() => setCopyError(false), 2500);
    }
  }

  async function handleGenerateSpeechIA(opcionId?: string) {
    if (!detalle) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await api.generarSpeechIA(detalle.id_contrato, {
        opcion_id: opcionId,
        contexto_gestor: aiContext.trim(),
        tono_objetivo: aiTono,
      });
      setCustomSpeech(res.speech);
      setAiMeta({ origen: res.origen, modelo: res.modelo });
    } catch (err) {
      setAiError(
        err instanceof ApiError
          ? err.message
          : "No se pudo generar el guion personalizado. Puedes usar o editar el guion base."
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handleConfirmSave() {
    if (!detalle) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await api.registrarGestion(detalle.id_contrato, {
        estado,
        opcion_rescate: opcionRescate || undefined,
        nota: nota.trim(),
        agente: agente.trim() || "Gestor Cobranzas",
      });
      const saved: GestionHumana = {
        estado: res.estado,
        opcion_rescate: res.opcion_rescate,
        nota: res.nota,
        agente: res.agente,
        updated_at: res.updated_at,
      };
      onGestionSaved(detalle.id_contrato, saved);
      setSuccessMsg(
        `Gestión registrada (${formatEstadoGestion(saved.estado)}). Guardado en sesión del servidor.`
      );
      setConfirmOpen(false);
    } catch (err) {
      setConfirmOpen(false);
      if (err instanceof ApiError && err.status === 404) {
        setErrorMsg(
          "El endpoint de gestión no está disponible en este backend. No se guardó ningún cambio."
        );
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : "No se pudo registrar la gestión."
        );
      }
    } finally {
      setSaving(false);
    }
  }

  if (!detalle) {
    return (
      <aside className="action-rail" data-tour="expediente" aria-label="Panel de acción del contrato">
        <div className="card" style={{ padding: 18, color: "var(--text-secondary)" }}>
          Selecciona un contrato de la lista para ver su guion de contacto, actividad GPS y registro de gestión.
        </div>
      </aside>
    );
  }

  const canalLabel =
    detalle.contacto_optimo?.canal_sugerido === "NO_CONTACTAR_COBRANZA"
      ? "No contactar por cobranza"
      : detalle.contacto_optimo?.canal_sugerido === "LLAMADA_PREVENTIVA"
      ? `Llamar · ${detalle.contacto_optimo?.franja_horaria ?? "Franja sugerida"}`
      : `WhatsApp · ${
          detalle.contacto_optimo?.franja_horaria &&
          detalle.contacto_optimo.franja_horaria !== "SIN_VENTANA_CONFIABLE"
            ? detalle.contacto_optimo.franja_horaria
            : "Horario flexible"
        }`;

  const activeScript =
    detalle.opciones_rescate?.find((o) => o.id === selectedScriptId) ??
    detalle.opciones_rescate?.[0];

  const km7 = detalle.pulso_operativo?.km_diarios_7d ?? null;
  const km30 = detalle.pulso_operativo?.km_diarios_base_30d ?? null;
  const maxKm = Math.max(km7 ?? 0, km30 ?? 0, 1);
  const semaforo = getSemaforoInfo(detalle);
  const severidad = formatSeveridad(detalle.nivel_severidad, detalle.probabilidad_atraso);

  return (
    <section
      className="action-rail"
      data-tour="expediente"
      aria-label={`Expediente y acciones para ${detalle.id_contrato}`}
    >
      {/* Parte 2: Cabecera protagonista del contrato seleccionado */}
      <div className="gosti-hero-card" style={{ padding: "14px 18px" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={{ flex: 1, minWidth: 240 }}>
            <div style={{ fontSize: 11, color: "#BFDBFE", fontWeight: 700, letterSpacing: "0.05em" }}>
              ACCIÓN RECOMENDADA
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{canalLabel}</div>
            {detalle.motivos_negocio?.[0] && (
              <p
                style={{
                  margin: "6px 0 0",
                  fontSize: 13,
                  color: "#EFF6FF",
                  lineHeight: 1.45,
                }}
              >
                {detalle.motivos_negocio[0]}
              </p>
            )}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-end",
              gap: 8,
              flexShrink: 0,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              <span
                className="badge tabular-nums"
                style={{
                  backgroundColor: "rgba(255,255,255,0.22)",
                  color: "#FFFFFF",
                  borderColor: "rgba(255,255,255,0.35)",
                  fontSize: 13,
                }}
                title="Riesgo estimado de atraso ≥ 7 días"
              >
                Riesgo {formatPercent(detalle.probabilidad_atraso, 0, "N/D")}
              </span>
              <span
                className="badge"
                style={{
                  backgroundColor: "rgba(255,255,255,0.14)",
                  color: "#FFFFFF",
                  borderColor: "rgba(255,255,255,0.25)",
                }}
              >
                {detalle.id_contrato} · {detalle.codigo_unidad}
              </span>
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <span
                className={`sev-badge ${severidad.toneClass}`}
                title={severidad.descripcion}
              >
                <span className="sev-square" aria-hidden="true" />
                <span>{severidad.etiqueta}</span>
              </span>
              <span
                className="badge"
                style={{ backgroundColor: "rgba(255,255,255,0.16)", color: "#FFFFFF" }}
              >
                {formatCarril(detalle.carril_triage)}
              </span>
              <span
                className="badge"
                style={{ backgroundColor: "rgba(255,255,255,0.16)", color: "#FFFFFF" }}
              >
                {formatEstadoGestion(detalle.gestion_humana?.estado)}
              </span>
              {detalle.bloqueo_activo && (
                <span className="badge badge-danger">
                  <Lock size={11} /> Bloqueo activo
                </span>
              )}
              {detalle.protegido && (
                <span className="badge badge-success">
                  <Shield size={11} /> Protegido
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Selector de pestañas + Guardar para luego */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div
          className="segmented-control"
          style={{ flex: "1 1 320px", maxWidth: 480 }}
          role="tablist"
          aria-label="Detalle y gestión del contrato"
        >
          <button
            id="rail-tab-gestionar"
            type="button"
            role="tab"
            aria-controls="rail-panel-gestionar"
            aria-selected={activeTab === "gestionar"}
            className={`segmented-tab ${activeTab === "gestionar" ? "active" : ""}`}
            onClick={() => setActiveTab("gestionar")}
          >
            Gestionar
          </button>
          <button
            id="rail-tab-actividad"
            type="button"
            role="tab"
            aria-controls="rail-panel-actividad"
            aria-selected={activeTab === "actividad"}
            className={`segmented-tab ${activeTab === "actividad" ? "active" : ""}`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 4,
            }}
            onClick={() => setActiveTab("actividad")}
          >
            <MapPin size={12} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>Actividad y Mapa</span>
          </button>
          <button
            id="rail-tab-crm"
            type="button"
            role="tab"
            aria-controls="rail-panel-crm"
            aria-selected={activeTab === "crm"}
            className={`segmented-tab ${activeTab === "crm" ? "active" : ""}`}
            onClick={() => setActiveTab("crm")}
          >
            CRM y Motivos
          </button>
        </div>

        <button
          type="button"
          className={`btn btn-sm ${isSavedForLater ? "btn-primary" : "btn-secondary"}`}
          aria-pressed={isSavedForLater}
          onClick={() => onToggleSaveForLater(detalle.id_contrato)}
        >
          {isSavedForLater ? (
            <>
              <BookmarkCheck size={14} />
              <span>Guardado para luego</span>
            </>
          ) : (
            <>
              <Bookmark size={14} />
              <span>Guardar para luego</span>
            </>
          )}
        </button>
      </div>

      {/* TAB 1: Gestionar (2 columnas: Guion a la izquierda + Registro a la derecha) */}
      {activeTab === "gestionar" && (
        <div
          id="rail-panel-gestionar"
          role="tabpanel"
          aria-labelledby="rail-tab-gestionar"
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          {detalle.protegido && detalle.motivo_proteccion && (
            <div className="alert-banner info" style={{ padding: "8px 10px" }}>
              <Shield size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: 12 }}>
                <strong>
                  {PROTECCION_META[detalle.motivo_proteccion]?.titulo ??
                    detalle.motivo_proteccion}
                </strong>
                <div style={{ marginTop: 1 }}>
                  {PROTECCION_META[detalle.motivo_proteccion]?.alcance}
                </div>
              </div>
            </div>
          )}

          <div className="detail-2col">
            <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {detalle.contacto_optimo?.canal_sugerido === "LLAMADA_PREVENTIVA" ? (
                    <Phone size={14} color="var(--gosti-blue)" />
                  ) : (
                    <MessageSquare size={14} color="var(--gosti-blue)" />
                  )}
                  <span>Contacto y speech</span>
                  {detalle.guia_servicios_millennium?.palanca_anti_ghosting && (
                    <InfoTooltip
                      align="left"
                      title="Enfoque sugerido"
                      text={detalle.guia_servicios_millennium.palanca_anti_ghosting}
                    />
                  )}
                </h3>

                {activeScript && (
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    {!detalle.protegido && (
                      <button
                        type="button"
                        className={`btn btn-sm ${aiPanelOpen || customSpeech ? "btn-primary" : "btn-secondary"}`}
                        onClick={() => setAiPanelOpen((v) => !v)}
                        aria-expanded={aiPanelOpen}
                      >
                        <Sparkles size={13} aria-hidden="true" />
                        Personalizar con IA
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        handleCopy(activeScript.id, customSpeech ?? activeScript.guion_whatsapp)
                      }
                    >
                      {copiedId === activeScript.id ? (
                        <>
                          <Check size={13} color="var(--success-text)" aria-hidden="true" />
                          Guion copiado
                        </>
                      ) : copyError ? (
                        <>
                          <AlertTriangle size={13} color="var(--warn-text)" aria-hidden="true" />
                          Copia manualmente
                        </>
                      ) : (
                        <>
                          <Copy size={13} aria-hidden="true" />
                          Copiar guion
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              <div className="kv-grid" style={{ padding: "8px 10px", borderRadius: "var(--radius-sm)", backgroundColor: "var(--gosti-surface-subtle)", border: "1px solid var(--gosti-border)" }}>
                <div className="kv-item">
                  <span className="kv-label">Canal recomendado</span>
                  <span className="kv-value" style={{ fontSize: 12.5 }}>
                    {formatCanal(detalle.contacto_optimo?.canal_sugerido)}
                  </span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">Franja histórica</span>
                  <span className="kv-value" style={{ fontSize: 12.5 }}>
                    {formatFranja(detalle.contacto_optimo?.franja_horaria)}
                  </span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">Tono de gestión</span>
                  <span className="kv-value" style={{ fontSize: 12.5 }}>
                    {detalle.tono_gestion}
                  </span>
                </div>
                <div className="kv-item">
                  <span className="kv-label">Día habitual pago</span>
                  <span className="kv-value" style={{ fontSize: 12.5 }}>
                    {detalle.contacto_optimo?.dia_habitual_pago || "Sin patrón claro"}
                  </span>
                </div>
              </div>

              {activeScript ? (
                <div>
                  {detalle.opciones_rescate.length > 1 ? (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                      {detalle.opciones_rescate.map((op) => (
                        <button
                          key={op.id}
                          type="button"
                          className={`tab-pill ${op.id === activeScript.id ? "active" : ""}`}
                          style={{ padding: "4px 9px", fontSize: 11.5 }}
                          onClick={() => {
                            setSelectedScriptId(op.id);
                            setCustomSpeech(null);
                            setAiMeta(null);
                          }}
                        >
                          {op.etiqueta}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6 }}>
                      {activeScript.etiqueta}
                    </div>
                  )}

                  {aiPanelOpen && !detalle.protegido && (
                    <div
                      style={{
                        marginBottom: 8,
                        padding: "10px 12px",
                        borderRadius: "var(--radius-sm)",
                        backgroundColor: "var(--gosti-surface-subtle)",
                        border: "1px solid var(--gosti-border)",
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        <label style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-secondary)" }}>
                          Tono:
                        </label>
                        <select
                          className="select"
                          style={{ fontSize: 12, padding: "4px 8px", flex: "1 1 160px" }}
                          value={aiTono}
                          onChange={(e) => setAiTono(e.target.value)}
                          disabled={aiLoading}
                        >
                          <option value="Empático y preventivo">Empático y preventivo</option>
                          <option value="Directo y resolutivo">Directo y resolutivo</option>
                          <option value="Soporte técnico y operativo">Soporte técnico y operativo</option>
                        </select>
                      </div>

                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <input
                          type="text"
                          className="input"
                          style={{ fontSize: 12, padding: "6px 9px", flex: "1 1 220px" }}
                          placeholder="Contexto del cliente (ej. reportó taller, pidió pago viernes...)"
                          maxLength={300}
                          value={aiContext}
                          onChange={(e) => setAiContext(e.target.value)}
                          disabled={aiLoading}
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={aiLoading}
                          onClick={() => handleGenerateSpeechIA(activeScript.id)}
                        >
                          {aiLoading ? (
                            <>
                              <Loader2 size={13} className="spin" aria-hidden="true" />
                              Generando...
                            </>
                          ) : (
                            <>
                              <Sparkles size={13} aria-hidden="true" />
                              Proponer guion
                            </>
                          )}
                        </button>
                      </div>

                      {aiError && (
                        <div style={{ fontSize: 11.5, color: "var(--warn-text)" }}>{aiError}</div>
                      )}
                      <div style={{ fontSize: 11, color: "var(--text-muted)" }}>
                        Sin PII ni coordenadas. Solo usa factores de riesgo y opciones aprobadas por Millennium.
                      </div>
                    </div>
                  )}

                  {customSpeech !== null ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <textarea
                        className="textarea script-box"
                        rows={4}
                        style={{ padding: "10px 12px", fontSize: 13, lineHeight: 1.5, resize: "vertical" }}
                        value={customSpeech}
                        onChange={(e) => setCustomSpeech(e.target.value)}
                        aria-label="Guion personalizado editable"
                      />
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                          fontSize: 11,
                          color: "var(--text-muted)",
                        }}
                      >
                        <span>
                          {aiMeta?.origen === "deepseek" ||
                          aiMeta?.origen === "gemini" ||
                          aiMeta?.origen === "openai"
                            ? `Propuesta IA (${aiMeta.modelo}) · editable antes de copiar`
                            : "Adaptación contextual (sin PII) · editable antes de copiar"}
                        </span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: "2px 8px", fontSize: 11 }}
                          onClick={() => {
                            setCustomSpeech(null);
                            setAiMeta(null);
                          }}
                        >
                          <RotateCcw size={11} aria-hidden="true" />
                          Restaurar base
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="script-box" style={{ padding: "10px 12px", fontSize: 13, lineHeight: 1.5 }}>
                      {activeScript.guion_whatsapp}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ color: "var(--text-secondary)", fontSize: 12.5 }}>
                  No hay guion disponible para este contrato.
                </div>
              )}
            </div>

            <div className="card" style={{ padding: 14 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                marginBottom: 8,
              }}
            >
              <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700 }}>
                Registrar gestión
              </h3>
              <InfoTooltip
                align="right"
                title="Registro de sesión"
                text="Se guarda en la sesión activa del servidor. El cierre definitivo de acuerdos se consolida en el CRM interno."
              />
            </div>

            {successMsg && (
              <div className="alert-banner success" role="status" aria-live="polite" style={{ marginBottom: 8, padding: "7px 10px" }}>
                <CheckCircle2 size={14} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span style={{ fontSize: 12 }}>{successMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="alert-banner danger" role="alert" style={{ marginBottom: 8, padding: "7px 10px" }}>
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <span style={{ fontSize: 12 }}>{errorMsg}</span>
              </div>
            )}

            <div className="form-row-2" style={{ marginBottom: 6 }}>
              <div className="field-group" style={{ marginBottom: 0 }}>
                <label htmlFor="rail-estado" style={{ fontSize: 11.5 }}>
                  Estado
                </label>
                <select
                  id="rail-estado"
                  className="select"
                  style={{ padding: "5px 8px", fontSize: 12.5 }}
                  value={estado}
                  onChange={(e) => setEstado(e.target.value as EstadoGestion)}
                >
                  {ESTADOS_GESTION.map((est) => (
                    <option key={est} value={est}>
                      {formatEstadoGestion(est)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group" style={{ marginBottom: 0 }}>
                <label htmlFor="rail-agente" style={{ fontSize: 11.5 }}>
                  Gestor
                </label>
                <input
                  id="rail-agente"
                  className="input"
                  style={{ padding: "5px 8px", fontSize: 12.5 }}
                  type="text"
                  value={agente}
                  onChange={(e) => setAgente(e.target.value)}
                />
              </div>
            </div>

            <div className="field-group" style={{ marginBottom: 6 }}>
              <label htmlFor="rail-opcion" style={{ fontSize: 11.5 }}>
                Opción de rescate
              </label>
              <select
                id="rail-opcion"
                className="select"
                style={{ padding: "5px 8px", fontSize: 12.5 }}
                value={opcionRescate}
                onChange={(e) => setOpcionRescate(e.target.value)}
              >
                <option value="">Sin opción específica</option>
                {detalle.opciones_rescate?.map((op) => (
                  <option key={op.id} value={op.id}>
                    {op.etiqueta}
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group" style={{ marginBottom: 8 }}>
              <label htmlFor="rail-nota" style={{ fontSize: 11.5 }}>
                Nota breve
              </label>
              <textarea
                id="rail-nota"
                className="textarea"
                style={{ padding: "5px 8px", fontSize: 12.5 }}
                rows={2}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder="Resultado del contacto o verificación..."
              />
            </div>

            <button
              ref={saveBtnRef}
              type="button"
              className="btn btn-primary"
              style={{ width: "100%", padding: "9px 14px" }}
              onClick={() => setConfirmOpen(true)}
              disabled={saving}
            >
              Guardar gestión
            </button>
          </div>
          </div>
        </div>
      )}

      {/* TAB 2: Actividad y Mapa histórico bajo demanda (2 columnas: Mapa ancho + Pulso/Semáforo) */}
      {activeTab === "actividad" && (
        <div
          id="rail-panel-actividad"
          role="tabpanel"
          aria-labelledby="rail-tab-actividad"
          style={{ display: "flex", flexDirection: "column", gap: 12 }}
        >
          {detailError && (
            <div className="alert-banner danger" role="alert">
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
              <span style={{ fontSize: 12 }}>{detailError}</span>
            </div>
          )}

          {detailLoading && (
            <div className="card" style={{ padding: 14, display: "flex", alignItems: "center", gap: 8 }}>
              <Loader2 size={16} color="var(--gosti-blue)" className="icon-spin" aria-hidden="true" />
              <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
                Actualizando detalle operativo...
              </span>
            </div>
          )}

          {detalle.estado_gps === "SIN_SENAL" && (
            <div className="alert-banner warn" style={{ padding: "9px 11px" }}>
              <WifiOff size={15} style={{ flexShrink: 0, marginTop: 2 }} />
              <span style={{ fontSize: 12 }}>
                <strong>Sin señal GPS. No asumir inactividad:</strong> no hay reportes recientes para estimar actividad ni ventana horaria.
              </span>
            </div>
          )}

          <div className="detail-2col-map">
          {/* Columna izquierda: Recorrido histórico bajo demanda (OpenStreetMap) */}
          <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                flexWrap: "wrap",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                  <History size={15} color="var(--gosti-blue)" />
                  <span>Recorrido histórico</span>
                  <InfoTooltip
                    align="left"
                    title={`Trayecto al ${fechaCorte}`}
                    text={
                      detalle.trayecto_historico?.disponible
                        ? `Consulta bajo demanda (${detalle.trayecto_historico.puntos_incluidos ?? 0}/${detalle.trayecto_historico.max_puntos ?? 1500} puntos válidos, sin direcciones ni coordenadas textuales).`
                        : "Consulta bajo demanda para la unidad seleccionada, sin direcciones ni coordenadas textuales."
                    }
                  />
                </h3>
              </div>

              <select
                className="select"
                style={{ width: "auto", padding: "4px 8px", fontSize: 11.5 }}
                aria-label="Período del recorrido histórico"
                value={trayectoDias}
                onChange={(e) => onLoadTrayecto(Number(e.target.value) as 7 | 14)}
                disabled={trayectoLoading}
              >
                <option value={7}>Últimos 7 días</option>
                <option value={14}>Últimos 14 días</option>
              </select>
            </div>

            {trayectoLoading && (
              <div style={{ padding: "12px 0", display: "flex", alignItems: "center", gap: 8 }}>
                <Loader2 size={16} color="var(--gosti-blue)" className="icon-spin" aria-hidden="true" />
                <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                  Consultando recorrido histórico de {detalle.codigo_unidad}...
                </span>
              </div>
            )}

            {trayectoError && (
              <div className="alert-banner danger" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                <span style={{ fontSize: 12 }}>{trayectoError}</span>
              </div>
            )}

            {!trayectoLoading && !trayectoError && detalle.trayecto_historico?.disponible && (
              <div>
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
                            <div style={{ fontWeight: 600, fontSize: 12 }}>
                              {seg.tipo === "drive" ? "Recorrido" : "Parada"} · {seg.fecha} (
                              {seg.hora_inicio}–{seg.hora_fin})
                            </div>
                            <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                              {seg.distancia_km !== null
                                ? `${seg.distancia_km.toFixed(1)} km`
                                : "Sin distancia"}{" "}
                              ·{" "}
                              {seg.duracion_min !== null && seg.duracion_min !== undefined
                                ? `${seg.duracion_min} min`
                                : "Duración sin dato"}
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
                            <div style={{ fontWeight: 600, fontSize: 12 }}>
                              {ev.etiqueta}
                            </div>
                            <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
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

            {!trayectoLoading &&
              !trayectoError &&
              showTrayecto &&
              !detalle.trayecto_historico?.disponible && (
                <div className="alert-banner warn" style={{ padding: "8px 10px" }}>
                  <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span style={{ fontSize: 12 }}>
                    No hay recorrido histórico disponible para este contrato en la ventana consultada.
                  </span>
                </div>
              )}
          </div>

          {/* Columna derecha: Pulso operativo + Semáforo Anti-Ghosting */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
          <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 13.5, fontWeight: 700, display: "flex", alignItems: "center", gap: 6 }}>
                <Activity size={15} color="var(--gosti-blue)" />
                <span>Pulso operativo (7d vs 30d)</span>
              </h3>
              <InfoTooltip
                align="right"
                title="Pulso operativo"
                text="Comparativa histórica de kilometraje diario y actividad operativa al corte."
              />
            </div>

            {km7 !== null && km30 !== null ? (
              <>
                <div
                  style={{
                    padding: 10,
                    borderRadius: "var(--radius-sm)",
                    backgroundColor: "var(--gosti-surface-subtle)",
                    border: "1px solid var(--gosti-border)",
                  }}
                >
                  <svg
                    viewBox="0 0 330 84"
                    width="100%"
                    height="84"
                    role="img"
                    aria-label={`Comparación de kilometraje diario: ${km7} km en 7 días frente a ${km30} km base de 30 días`}
                  >
                    <text x="0" y="16" fontSize="10.5" fill="var(--text-secondary)" fontWeight="600">
                      Últimos 7d
                    </text>
                    <rect x="82" y="6" width="176" height="13" rx="6.5" fill="var(--gosti-track)" />
                    <rect
                      x="82"
                      y="6"
                      width={Math.max(8, (km7 / maxKm) * 176)}
                      height="13"
                      rx="6.5"
                      fill="var(--gosti-blue)"
                    />
                    <text x="266" y="16" fontSize="11" fill="var(--text-primary)" fontWeight="700">
                      {km7.toFixed(1)} km/d
                    </text>

                    <text x="0" y="45" fontSize="10.5" fill="var(--text-secondary)" fontWeight="600">
                      Base 30d
                    </text>
                    <rect x="82" y="35" width="176" height="13" rx="6.5" fill="var(--gosti-track)" />
                    <rect
                      x="82"
                      y="35"
                      width={Math.max(8, (km30 / maxKm) * 176)}
                      height="13"
                      rx="6.5"
                      fill="#94A3B8"
                    />
                    <text x="266" y="45" fontSize="11" fill="var(--text-primary)" fontWeight="700">
                      {km30.toFixed(1)} km/d
                    </text>

                    <text x="0" y="73" fontSize="10.5" fill="var(--text-muted)">
                      Variación vs. promedio habitual:{" "}
                      {formatSignedPercent(detalle.pulso_operativo?.variacion_km_pct)}
                    </text>
                  </svg>
                </div>

                <div className="kv-grid">
                  <div className="kv-item">
                    <span className="kv-label">Km diarios (7d)</span>
                    <span className="kv-value tabular-nums">
                      {formatNumber(km7, "km/día")}
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Base (30d)</span>
                    <span className="kv-value tabular-nums">
                      {formatNumber(km30, "km/día")}
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Horas activas (7d)</span>
                    <span className="kv-value tabular-nums">
                      {formatNumber(detalle.pulso_operativo?.horas_activas_7d, "h")}
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Días trabajados</span>
                    <span className="kv-value tabular-nums">
                      {formatNumber(detalle.pulso_operativo?.dias_trabajados_7d, "días", 0)}
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Mayor parada</span>
                    <span className="kv-value tabular-nums">
                      {formatNumber(detalle.pulso_operativo?.max_parada_horas_7d, "h")}
                    </span>
                  </div>
                  <div className="kv-item">
                    <span className="kv-label">Variación</span>
                    <span className="kv-value tabular-nums">
                      {formatSignedPercent(detalle.pulso_operativo?.variacion_km_pct)}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              <div className="alert-banner info" style={{ padding: "8px 10px" }}>
                <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                <span style={{ fontSize: 12 }}>
                  Métricas de actividad: <strong>Pendiente de ingesta GPS</strong> (no equivale a cero). Gestiona este contrato por su historial de pagos y alertas técnicas.
                </span>
              </div>
            )}
          </div>

          <div className="card" style={{ padding: 13, display: "flex", flexDirection: "column", gap: 10 }}>
            <div className={`semaforo-box ${semaforo.tone}`}>
              <div style={{ fontWeight: 700, fontSize: 12.5 }}>{semaforo.titulo}</div>
              <div style={{ fontSize: 12, marginTop: 2 }}>{semaforo.texto}</div>
            </div>

            <div className="kv-grid">
              <div className="kv-item">
                <span className="kv-label">Franja histórica</span>
                <span className="kv-value">
                  {formatFranja(detalle.contacto_optimo?.franja_horaria)}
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
                <span className="kv-label">% hist. movimiento</span>
                <span className="kv-value tabular-nums">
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
            </div>
          </div>
          </div>
          </div>
        </div>
      )}

      {/* TAB 3: Contexto, Motivos y Verificación CRM (2 columnas) */}
      {activeTab === "crm" && (
        <div
          id="rail-panel-crm"
          role="tabpanel"
          aria-labelledby="rail-tab-crm"
          className="detail-2col"
        >
          <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="kv-grid">
              <div className="kv-item">
                <span className="kv-label">Próxima cuota</span>
                <span className="kv-value tabular-nums">
                  {detalle.numero_cuota_proxima !== null
                    ? `Cuota ${detalle.numero_cuota_proxima}`
                    : "Sin dato"}
                </span>
              </div>
              <div className="kv-item">
                <span className="kv-label">Situación</span>
                <span className="kv-value">
                  {formatArquetipo(detalle.arquetipo_id, detalle.arquetipo_etiqueta)}
                </span>
              </div>
              <div className="kv-item">
                <span className="kv-label">Canal recomendado</span>
                <span className="kv-value">
                  {formatCanal(detalle.contacto_optimo?.canal_sugerido)}
                </span>
              </div>
              <div className="kv-item">
                <span className="kv-label">Tono de gestión</span>
                <span className="kv-value">{detalle.tono_gestion}</span>
              </div>
              <div className="kv-item">
                <span className="kv-label">Salud de riesgo</span>
                <span className="kv-value">
                  <span className={`sev-badge ${severidad.toneClass}`} title={severidad.descripcion}>
                    <span className="sev-square" aria-hidden="true" />
                    <span>{severidad.etiqueta}</span>
                  </span>
                </span>
              </div>
            </div>

            {detalle.motivos_negocio?.length > 0 && (
              <div style={{ borderTop: "1px solid var(--gosti-border)", paddingTop: 10 }}>
                <div className="section-eyebrow" style={{ marginBottom: 6 }}>
                  Motivos de priorización
                </div>
                <ul className="motivos-list" style={{ fontSize: 12.5 }}>
                  {detalle.motivos_negocio.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              </div>
            )}

            {detalle.pulso_operativo?.eventos_salud_7d?.length > 0 && (
              <div style={{ borderTop: "1px solid var(--gosti-border)", paddingTop: 10 }}>
                <div className="section-eyebrow" style={{ marginBottom: 6 }}>
                  Eventos de salud (7d)
                </div>
                <ul className="motivos-list" style={{ fontSize: 12 }}>
                  {detalle.pulso_operativo.eventos_salud_7d.map((ev, i) => (
                    <li key={i}>{formatEventoHumano(ev)}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="card" style={{ padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 6,
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  fontSize: 13.5,
                  fontWeight: 700,
                }}
              >
                <ClipboardCheck size={15} color="var(--gosti-blue)" />
                Guía CRM Millennium
              </span>
              <span className="badge badge-warn" style={{ fontSize: 11 }}>
                Verificar elegibilidad en CRM interno
              </span>
            </div>

            <p style={{ margin: 0, fontSize: 13 }}>
              <strong>Oferta sugerida:</strong>{" "}
              {detalle.resiliencia?.oferta_sugerida || "Sin oferta definida"}
            </p>

            {detalle.guia_servicios_millennium?.servicios_a_verificar_en_crm?.length > 0 && (
              <ul className="motivos-list" style={{ fontSize: 12.5 }}>
                {detalle.guia_servicios_millennium.servicios_a_verificar_en_crm.map(
                  (srv, idx) => (
                    <li key={idx}>{srv}</li>
                  )
                )}
              </ul>
            )}
          </div>
        </div>
      )}

      {confirmOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-gestion-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setConfirmOpen(false);
            }
          }}
        >
          <div className="card modal-card">
            <h3 id="confirm-gestion-title" style={{ margin: "0 0 8px", fontSize: 16 }}>
              Confirmar registro de gestión
            </h3>
            <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
              Se registrará el estado <strong>{formatEstadoGestion(estado)}</strong> para{" "}
              <strong>{detalle.id_contrato}</strong> en la sesión actual del servidor.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                ref={modalCancelBtnRef}
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmOpen(false)}
                disabled={saving}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleConfirmSave}
                disabled={saving}
              >
                {saving ? "Guardando..." : "Confirmar y guardar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
