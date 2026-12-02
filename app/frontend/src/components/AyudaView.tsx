import { BookOpen, Clock, Compass, HelpCircle, Lock, Shield, Sparkles } from "lucide-react";

interface AyudaViewProps {
  fechaCorte: string;
  onStartTour?: () => void;
}

export function AyudaView({ fechaCorte, onStartTour }: AyudaViewProps) {
  return (
    <section aria-label="Guía de uso y criterios operativos">
      <div className="page-header" style={{ alignItems: "center" }}>
        <div>
          <h1 className="page-title">Guía de uso</h1>
          <p className="page-subtitle">
            Criterios de priorización, reglas de contactabilidad, privacidad y glosario operativo de la consola.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="badge badge-blue">Corte de datos: {fechaCorte}</span>
          {onStartTour && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onStartTour}
            >
              <Compass size={14} aria-hidden="true" />
              <span>Iniciar tour interactivo</span>
            </button>
          )}
        </div>
      </div>

      {/* Referencia visual: Carriles + Semáforo de Contactabilidad */}
      <div className="dashboard-2col">
        <article
          className="card kpi-accent-blue"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BookOpen size={17} color="var(--gosti-blue)" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              1. Orden de trabajo y carriles de atención
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
            La Agenda prioriza <strong>Por gestionar (Top 20%)</strong> y separa los casos guardados en <strong>Para luego</strong> y las cuentas protegidas del <strong>Escudo Anti-Fricción</strong>:
          </p>

          <div className="guide-matrix-grid">
            <div className="guide-matrix-item">
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13 }}>
                <span className="lane-dot lane-salud" aria-hidden="true" />
                <span>Salud del Activo</span>
              </div>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                Pagos al día con caída brusca, parada larga o posible impacto. Prioriza soporte antes de cobrar.
              </span>
            </div>

            <div className="guide-matrix-item">
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13 }}>
                <span className="lane-dot lane-estres" aria-hidden="true" />
                <span>Estrés de Flujo</span>
              </div>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                Vehículo operando con pagos parciales o fraccionados. Propón acuerdo temprano o plan formal.
              </span>
            </div>

            <div className="guide-matrix-item">
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13 }}>
                <span className="lane-dot lane-telemetria" aria-hidden="true" />
                <span>Telemetría y Control</span>
              </div>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                Sin señal con riesgo de pago o unidad bloqueada. Coordina revisión técnica o regularización.
              </span>
            </div>

            <div className="guide-matrix-item">
              <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: 13 }}>
                <span className="lane-dot lane-escudo" aria-hidden="true" />
                <span>Escudo Anti-Fricción</span>
              </div>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                Prepagados (total o semana 45) y fallas técnicas GPS al día. Excluidos de cobranza dura.
              </span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 2 }}>
            <span className="badge badge-blue">
              <Sparkles size={11} aria-hidden="true" />
              Alerta GPS
            </span>
            <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
              Cliente puntual en pagos con anomalía operativa detectada por telemetría.
            </span>
          </div>
        </article>

        <article
          className="card kpi-accent-indigo"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Clock size={17} color="var(--kpi-indigo)" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              2. Semáforo de Contactabilidad (histórico al {fechaCorte})
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
            Calculado sobre patrones históricos hasta el corte (no muestra ubicación GPS ni disponibilidad en vivo):
          </p>

          <div className="guide-matrix-item">
            <div>
              <span className="badge badge-success">Baja fricción · Llamada preventiva</span>
            </div>
            <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
              Al menos 2 días históricos válidos y &lt; 20% de tiempo en movimiento sin congestión severa. Ideal para llamada consultiva.
            </span>
          </div>

          <div className="guide-matrix-item">
            <div>
              <span className="badge badge-warn">Alta fricción · WhatsApp corto 1 dígito</span>
            </div>
            <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
              Franja de conducción intensa o tráfico denso. Evita llamar para prevenir corte o fatiga de cobranza.
            </span>
          </div>

          <div className="guide-matrix-item">
            <div>
              <span className="badge badge-neutral">Sin ventana GPS · Horario flexible</span>
            </div>
            <span style={{ fontSize: 12.5, color: "var(--text-secondary)" }}>
              Cobertura &lt; 2 días o equipo sin señal reciente. Usa WhatsApp corto sin asumir inactividad.
            </span>
          </div>
        </article>
      </div>

      {/* Integridad GPS / Privacidad + Glosario */}
      <div className="dashboard-2col">
        <article
          className="card kpi-accent-emerald"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Shield size={17} color="var(--kpi-emerald)" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              3. Integridad GPS y Privacidad (Ley N.° 29733)
            </h2>
          </div>
          <ul className="motivos-list" style={{ fontSize: 13 }}>
            <li>
              <strong>Sin señal GPS ≠ inactividad:</strong> cuando un equipo reporta{" "}
              <code>SIN_SENAL</code> o métricas en <code>null</code>, nunca se imputan como{" "}
              <code>0</code>; se muestran como <em>Pendiente de ingesta GPS</em> y deben revisarse con soporte técnico antes de cobrar.
            </li>
            <li>
              <strong>Privacidad en rutas históricas:</strong> los listados nunca exponen coordenadas ni direcciones. El mapa OpenStreetMap se consulta bajo demanda solo para la unidad seleccionada en <em>Actividad y Mapa</em> y sin unir tramos separados por silencios GPS.
            </li>
            <li>
              <strong>Validación en CRM interno:</strong> antes de confirmar congelamiento de beneficios, asistencias o acuerdos, verifica la elegibilidad en el CRM interno de Millennium.
            </li>
          </ul>
        </article>

        <article
          className="card kpi-accent-amber"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <HelpCircle size={17} color="var(--kpi-amber)" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              4. Glosario de cobranza preventiva
            </h2>
          </div>
          <ul className="motivos-list" style={{ fontSize: 13 }}>
            <li>
              <strong>Contactabilidad / RPC (Right Party Contact):</strong> capacidad efectiva de lograr respuesta del titular en lugar de buzones o cortes de llamada.
            </li>
            <li>
              <strong>Fatiga de cobranza:</strong> rechazo o bloqueo de llamadas cuando se insiste en horarios de alta fricción vial o sin ofrecer alternativas claras de soporte.
            </li>
            <li>
              <strong><Sparkles size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} aria-hidden="true" />Alerta GPS:</strong> clientes que van al día en pagos pero muestran caída brusca de actividad, parada prolongada o eventos críticos en su unidad.
            </li>
            <li>
              <strong><Lock size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} aria-hidden="true" />Registro de sesión:</strong> los estados guardados en la Agenda persisten en el backend; el cierre definitivo de acuerdos se consolida en el CRM corporativo.
            </li>
          </ul>
        </article>
      </div>
    </section>
  );
}
