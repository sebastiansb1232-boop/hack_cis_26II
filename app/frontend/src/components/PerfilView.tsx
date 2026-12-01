import { useEffect, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  LogOut,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";
import type { HealthResponse } from "../types/api";

export interface OperatorProfile {
  displayName: string;
  roleTitle: string;
  defaultShift: string;
  defaultSort: "probabilidad" | "contactabilidad" | "prioridad";
}

interface PerfilViewProps {
  profile: OperatorProfile;
  authUsername: string;
  fechaCorte: string;
  health: HealthResponse | null;
  healthError: boolean;
  savedCount: number;
  onSaveProfile: (next: OperatorProfile, applyToAgenda: boolean) => void;
  onClearSavedForLater: () => void;
  onLogout: () => void;
}

export function PerfilView({
  profile,
  authUsername,
  fechaCorte,
  health,
  healthError,
  savedCount,
  onSaveProfile,
  onClearSavedForLater,
  onLogout,
}: PerfilViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [roleTitle, setRoleTitle] = useState(profile.roleTitle);
  const [defaultShift, setDefaultShift] = useState(profile.defaultShift);
  const [defaultSort, setDefaultSort] = useState(profile.defaultSort);
  const [applyToAgenda, setApplyToAgenda] = useState(true);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setRoleTitle(profile.roleTitle);
    setDefaultShift(profile.defaultShift);
    setDefaultSort(profile.defaultSort);
  }, [profile]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedName = displayName.trim() || authUsername || "Gestor Cobranzas";
    const cleanedRole = roleTitle.trim() || "Gestor de Cobranzas Preventivas";
    onSaveProfile(
      {
        displayName: cleanedName,
        roleTitle: cleanedRole,
        defaultShift,
        defaultSort,
      },
      applyToAgenda
    );
    setSavedNotice(
      applyToAgenda
        ? "Preferencias guardadas y aplicadas a la Agenda de trabajo."
        : "Preferencias de perfil guardadas."
    );
  }

  return (
    <section aria-label="Configuración de perfil del gestor">
      <div className="page-header" style={{ alignItems: "center" }}>
        <div>
          <h1 className="page-title">Mi perfil</h1>
          <p className="page-subtitle">
            Personaliza tu identidad de registro, turno habitual y orden predeterminado en la Agenda.
          </p>
        </div>
        <span className="badge badge-neutral">Usuario: {authUsername}</span>
      </div>

      <div className="dashboard-2col">
        {/* Columna izquierda: Datos y preferencias */}
        <form className="card kpi-accent-blue" style={{ padding: 18 }} onSubmit={handleSubmit}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
            <User size={17} color="var(--gosti-blue)" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Preferencias del gestor
            </h2>
          </div>

          {savedNotice && (
            <div className="alert-banner success" style={{ marginBottom: 12 }}>
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <span style={{ fontSize: 12.5 }}>{savedNotice}</span>
            </div>
          )}

          <div className="field-group">
            <label htmlFor="perfil-nombre">Nombre visible (prellena el campo Gestor)</label>
            <input
              id="perfil-nombre"
              type="text"
              className="input"
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                setSavedNotice(null);
              }}
              placeholder="Ej. Ana Torres"
            />
          </div>

          <div className="field-group">
            <label htmlFor="perfil-cargo">Cargo o célula operativa</label>
            <input
              id="perfil-cargo"
              type="text"
              className="input"
              value={roleTitle}
              onChange={(e) => {
                setRoleTitle(e.target.value);
                setSavedNotice(null);
              }}
              placeholder="Ej. Cobranza Preventiva · Turno Mañana"
            />
          </div>

          <div className="form-row-2" style={{ marginBottom: 12 }}>
            <div className="field-group" style={{ marginBottom: 0 }}>
              <label htmlFor="perfil-turno">Turno predeterminado</label>
              <select
                id="perfil-turno"
                className="select"
                value={defaultShift}
                onChange={(e) => {
                  setDefaultShift(e.target.value);
                  setSavedNotice(null);
                }}
              >
                <option value="">Todas las franjas</option>
                <option value="08:00-11:00">08:00–11:00</option>
                <option value="11:00-14:00">11:00–14:00</option>
                <option value="14:00-17:00">14:00–17:00</option>
                <option value="17:00-19:00">17:00–19:00</option>
              </select>
            </div>

            <div className="field-group" style={{ marginBottom: 0 }}>
              <label htmlFor="perfil-orden">Orden inicial de Agenda</label>
              <select
                id="perfil-orden"
                className="select"
                value={defaultSort}
                onChange={(e) => {
                  setDefaultSort(
                    e.target.value as "probabilidad" | "contactabilidad" | "prioridad"
                  );
                  setSavedNotice(null);
                }}
              >
                <option value="probabilidad">Mayor riesgo</option>
                <option value="contactabilidad">Mejor contactabilidad</option>
                <option value="prioridad">Prioridad</option>
              </select>
            </div>
          </div>

          <label
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              cursor: "pointer",
              marginBottom: 14,
            }}
          >
            <input
              type="checkbox"
              checked={applyToAgenda}
              onChange={(e) => setApplyToAgenda(e.target.checked)}
            />
            <span>Aplicar turno y orden inmediatamente a la Agenda</span>
          </label>

          <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
            <Save size={15} />
            Guardar cambios
          </button>
        </form>

        {/* Columna derecha: Sesión, guardados y entorno */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <section className="card" style={{ padding: 18 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <ShieldCheck size={17} color="#059669" />
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                Sesión y entorno activo
              </h2>
            </div>

            <div className="kv-grid" style={{ marginBottom: 14 }}>
              <div className="kv-item">
                <span className="kv-label">Cuenta autenticada</span>
                <span className="kv-value">{authUsername}</span>
              </div>
              <div className="kv-item">
                <span className="kv-label">Cargo registrado</span>
                <span className="kv-value">{profile.roleTitle}</span>
              </div>
              <div className="kv-item">
                <span className="kv-label">Estado API</span>
                <span className="kv-value">
                  {healthError
                    ? "Sin conexión"
                    : health
                    ? `Conectado (${health.data_mode === "mock" ? "Demo" : "Producción"})`
                    : "Verificando..."}
                </span>
              </div>
              <div className="kv-item">
                <span className="kv-label">Corte de cartera</span>
                <span className="kv-value tabular-nums">{fechaCorte}</span>
              </div>
              <div className="kv-item">
                <span className="kv-label">Contrato JSON</span>
                <span className="kv-value tabular-nums">
                  {health?.schema_version ? `v${health.schema_version}` : "v1.5"}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ color: "var(--danger-text)", borderColor: "var(--danger-border)" }}
              onClick={onLogout}
            >
              <LogOut size={15} />
              Cerrar sesión
            </button>
          </section>

          <section className="card" style={{ padding: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Bookmark size={16} color="var(--gosti-blue)" />
                <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>
                  Lista personal «Para luego»
                </h2>
              </div>
              <span className="badge badge-blue tabular-nums">{savedCount} guardados</span>
            </div>

            <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-secondary)" }}>
              Los contratos marcados para seguimiento posterior se almacenan en este navegador para tu turno.
            </p>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={savedCount === 0}
              onClick={onClearSavedForLater}
            >
              <Trash2 size={14} />
              Vaciar lista Para luego
            </button>
          </section>
        </div>
      </div>
    </section>
  );
}
