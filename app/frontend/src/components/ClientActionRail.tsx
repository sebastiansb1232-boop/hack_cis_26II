import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Lock,
  Shield,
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
  formatCarril,
  formatEstadoGestion,
  formatEventoHumano,
} from "../utils/formatters";

interface ClientActionRailProps {
  detalle: ContratoDetalle | null;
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

export function ClientActionRail({
  detalle,
  onGestionSaved,
}: ClientActionRailProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [estado, setEstado] = useState<EstadoGestion>("contactado");
  const [opcionRescate, setOpcionRescate] = useState("");
  const [nota, setNota] = useState("");
  const [agente, setAgente] = useState(auth.getUser() ?? "Gestor Cobranzas");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!detalle) return;
    setEstado(detalle.gestion_humana?.estado ?? "contactado");
    setOpcionRescate(
      detalle.gestion_humana?.opcion_rescate ??
        detalle.opciones_rescate?.[0]?.id ??
        ""
    );
    setNota(detalle.gestion_humana?.nota ?? "");
    if (detalle.gestion_humana?.agente) {
      setAgente(detalle.gestion_humana.agente);
    }
    setSuccessMsg(null);
    setErrorMsg(null);
  }, [detalle?.id_contrato]);

  async function handleCopy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      setCopiedId(null);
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
        `Gestión registrada (${formatEstadoGestion(saved.estado)}). Guardado en memoria del servidor para esta sesión.`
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
      <aside className="action-rail" aria-label="Panel de acción del contrato">
        <div className="card" style={{ padding: 18, color: "var(--text-secondary)" }}>
          Selecciona un contrato para ver sus motivos, guion WhatsApp y registro de gestión.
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

  return (
    <aside className="action-rail" aria-label={`Acciones para ${detalle.id_contrato}`}>
      {/* Nivel 1: Qué hacer ahora */}
      <div className="gosti-hero-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 8,
            marginBottom: 10,
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: "#BFDBFE", fontWeight: 600 }}>
              ACCIÓN RECOMENDADA
            </div>
            <div style={{ fontSize: 17, fontWeight: 700, marginTop: 2 }}>{canalLabel}</div>
          </div>
          <span
            className="badge"
            style={{
              backgroundColor: "rgba(255,255,255,0.18)",
              color: "#FFFFFF",
              borderColor: "rgba(255,255,255,0.3)",
            }}
          >
            {detalle.id_contrato} · {detalle.codigo_unidad}
          </span>
        </div>

        {detalle.motivos_negocio?.[0] && (
          <p style={{ margin: "0 0 10px", fontSize: 13, color: "#EFF6FF", lineHeight: 1.45 }}>
            {detalle.motivos_negocio[0]}
          </p>
        )}

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span
            className="badge"
            style={{
              backgroundColor: "rgba(255,255,255,0.16)",
              color: "#FFFFFF",
            }}
          >
            {formatCarril(detalle.carril_triage)}
          </span>
          <span
            className="badge"
            style={{
              backgroundColor: "rgba(255,255,255,0.16)",
              color: "#FFFFFF",
            }}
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

      {/* Protección si aplica */}
      {detalle.protegido && detalle.motivo_proteccion && (
        <div className="alert-banner info">
          <Shield size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ fontSize: 12.5 }}>
            <strong>
              {PROTECCION_META[detalle.motivo_proteccion]?.titulo ??
                detalle.motivo_proteccion}
            </strong>
            <div style={{ marginTop: 2 }}>
              {PROTECCION_META[detalle.motivo_proteccion]?.alcance}
            </div>
          </div>
        </div>
      )}

      {/* Nivel 2: Contexto y Guía CRM colapsable para no saturar */}
      <details className="card" style={{ padding: 14 }}>
        <summary
          style={{
            cursor: "pointer",
            fontWeight: 700,
            fontSize: 13.5,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <ClipboardCheck size={15} color="var(--gosti-blue)" />
            Contexto y verificación CRM
          </span>
          <span className="badge badge-warn" style={{ fontSize: 11 }}>
            Verificar en CRM
          </span>
        </summary>

        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="kv-grid">
            <div className="kv-item">
              <span className="kv-label">Próxima cuota</span>
              <span className="kv-value">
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
          </div>

          {detalle.motivos_negocio?.length > 1 && (
            <ul className="motivos-list" style={{ fontSize: 12.5 }}>
              {detalle.motivos_negocio.slice(1, 3).map((m, idx) => (
                <li key={idx}>{m}</li>
              ))}
            </ul>
          )}

          {detalle.pulso_operativo?.eventos_salud_7d?.length > 0 && (
            <div>
              <div className="kv-label" style={{ marginBottom: 4 }}>
                Eventos (7d)
              </div>
              <ul className="motivos-list" style={{ fontSize: 12 }}>
                {detalle.pulso_operativo.eventos_salud_7d.map((ev, i) => (
                  <li key={i}>{formatEventoHumano(ev)}</li>
                ))}
              </ul>
            </div>
          )}

          <div style={{ borderTop: "1px solid var(--gosti-border)", paddingTop: 8 }}>
            <p style={{ margin: "0 0 6px", fontSize: 12.5 }}>
              <strong>Oferta sugerida:</strong>{" "}
              {detalle.resiliencia?.oferta_sugerida || "Sin oferta definida"}
            </p>
            <div className="badge badge-warn" style={{ marginBottom: 6, fontSize: 11 }}>
              Verificar elegibilidad en CRM interno
            </div>
            {detalle.guia_servicios_millennium?.servicios_a_verificar_en_crm?.length > 0 && (
              <ul className="motivos-list" style={{ fontSize: 12 }}>
                {detalle.guia_servicios_millennium.servicios_a_verificar_en_crm.map(
                  (srv, idx) => (
                    <li key={idx}>{srv}</li>
                  )
                )}
              </ul>
            )}
          </div>
        </div>
      </details>

      {/* Guion WhatsApp directo */}
      {detalle.opciones_rescate?.length > 0 && (
        <div className="card" style={{ padding: 14 }}>
          <h3 style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 700 }}>
            Guion de contacto
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {detalle.opciones_rescate.map((op) => (
              <div
                key={op.id}
                style={{
                  border: "1px solid var(--gosti-border)",
                  borderRadius: "var(--radius-sm)",
                  padding: 10,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 6,
                    marginBottom: 6,
                  }}
                >
                  <strong style={{ fontSize: 12 }}>{op.etiqueta}</strong>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleCopy(op.id, op.guion_whatsapp)}
                  >
                    {copiedId === op.id ? (
                      <>
                        <Check size={13} color="var(--success-text)" />
                        Guion copiado
                      </>
                    ) : (
                      <>
                        <Copy size={13} />
                        Copiar guion
                      </>
                    )}
                  </button>
                </div>
                <div className="script-box">{op.guion_whatsapp}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Registrar gestión humana */}
      <div className="card" style={{ padding: 14 }}>
        <h3 style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 700 }}>
          Registrar gestión
        </h3>
        <p style={{ margin: "0 0 10px", fontSize: 11.5, color: "var(--text-muted)" }}>
          Se guarda temporalmente en memoria del servidor (no sustituye al CRM permanente).
        </p>

        {successMsg && (
          <div className="alert-banner success" style={{ marginBottom: 10 }}>
            <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span style={{ fontSize: 12 }}>{successMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="alert-banner danger" style={{ marginBottom: 10 }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span style={{ fontSize: 12 }}>{errorMsg}</span>
          </div>
        )}

        <div className="field-group">
          <label htmlFor="rail-estado">Estado</label>
          <select
            id="rail-estado"
            className="select"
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

        <div className="field-group">
          <label htmlFor="rail-opcion">Opción de rescate</label>
          <select
            id="rail-opcion"
            className="select"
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

        <div className="field-group">
          <label htmlFor="rail-agente">Gestor</label>
          <input
            id="rail-agente"
            className="input"
            type="text"
            value={agente}
            onChange={(e) => setAgente(e.target.value)}
          />
        </div>

        <div className="field-group">
          <label htmlFor="rail-nota">Nota breve</label>
          <textarea
            id="rail-nota"
            className="textarea"
            rows={2}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Resultado del contacto o verificación..."
          />
        </div>

        <button
          type="button"
          className="btn btn-primary"
          style={{ width: "100%" }}
          onClick={() => setConfirmOpen(true)}
          disabled={saving}
        >
          Guardar gestión
        </button>
      </div>

      {confirmOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar registro de gestión"
        >
          <div className="card modal-card">
            <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>
              Confirmar registro de gestión
            </h3>
            <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
              Se registrará el estado <strong>{formatEstadoGestion(estado)}</strong> para{" "}
              <strong>{detalle.id_contrato}</strong> en la sesión actual del servidor.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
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
    </aside>
  );
}
