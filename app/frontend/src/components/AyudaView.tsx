import { BookOpen, Clock, HelpCircle, Lock, Shield, Sparkles } from "lucide-react";

interface AyudaViewProps {
  fechaCorte: string;
}

export function AyudaView({ fechaCorte }: AyudaViewProps) {
  return (
    <section aria-label="Guía de uso y criterios operativos">
      <div className="page-header" style={{ alignItems: "center" }}>
        <div>
          <h1 className="page-title">Guía de uso</h1>
          <p className="page-subtitle">
            Criterios de priorización, reglas de contactabilidad y alcance técnico de la consola operativa.
          </p>
        </div>
        <span className="badge badge-blue">Corte de datos: {fechaCorte}</span>
      </div>

      <div className="dashboard-2col">
        {/* Card 1: Orden de trabajo en 3 bandejas */}
        <article
          className="card kpi-accent-blue"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BookOpen size={17} color="var(--gosti-blue)" style={{ flexShrink: 0 }} />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              1. Orden de trabajo diario (3 bandejas)
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
            La Agenda separa la cartera en tres listas mutuamente excluyentes para evitar confusión entre cobro preventivo, seguimiento personal y cuentas protegidas:
          </p>
          <ul className="motivos-list" style={{ fontSize: 13 }}>
            <li>
              <strong>Por gestionar (Top 20%):</strong> contratos con mayor probabilidad estimada de alcanzar atraso ≥ 7 días en la quincena. Es la cola principal de trabajo diario.
            </li>
            <li>
              <strong>Para luego:</strong> lista personal del gestor para guardar casos que conviene retomar más tarde en la franja sugerida de su turno.
            </li>
            <li>
              <strong>Protegidos (Escudo Anti-Fricción):</strong> contratos con cuotas prepagadas (en <code>0.0%</code>) o al día en pagos con silencio técnico de GPS. No deben recibir cobranza.
            </li>
          </ul>
        </article>

        {/* Card 2: Semáforo de Contactabilidad */}
        <article
          className="card kpi-accent-indigo"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Clock size={17} color="#4F46E5" style={{ flexShrink: 0 }} />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              2. Semáforo de Contactabilidad y franja horaria
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: 13, color: "var(--text-secondary)" }}>
            Calculado sobre patrones históricos de telemetría hasta el corte{" "}
            <strong>{fechaCorte}</strong> (no muestra ubicación GPS ni disponibilidad en tiempo real):
          </p>
          <ul className="motivos-list" style={{ fontSize: 13 }}>
            <li>
              <strong style={{ color: "var(--success-text)" }}>Baja fricción (Llamada preventiva):</strong>{" "}
              franja con al menos 2 días históricos válidos y &lt; 20% de tiempo en movimiento sin congestión severa. Ideal para llamada consultiva.
            </li>
            <li>
              <strong style={{ color: "var(--warn-text)" }}>Alta fricción (WhatsApp corto 1 dígito):</strong>{" "}
              bloque con conducción intensa o tráfico pesado; se evita llamar para prevenir rechazos y fatiga de cobranza.
            </li>
            <li>
              <strong>Sin ventana GPS confiable:</strong> cobertura insuficiente (&lt; 2 días) o equipo sin señal reciente. Se recomienda WhatsApp corto flexible.
            </li>
          </ul>
        </article>

        {/* Card 3: Escudo y Privacidad */}
        <article
          className="card kpi-accent-emerald"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Shield size={17} color="#059669" style={{ flexShrink: 0 }} />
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
              <strong>Privacidad en rutas históricas:</strong> los listados nunca exponen coordenadas ni direcciones. El mapa OpenStreetMap se consulta bajo demanda solo para la unidad seleccionada en la pestaña <em>Actividad y Mapa</em> y sin unir tramos separados por silencios GPS.
            </li>
            <li>
              <strong>Validación en CRM interno:</strong> antes de confirmar congelamiento de beneficios, asistencias o acuerdos, el gestor debe verificar la elegibilidad en el CRM interno de Millennium.
            </li>
          </ul>
        </article>

        {/* Card 4: Glosario operativo */}
        <article
          className="card kpi-accent-amber"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <HelpCircle size={17} color="#D97706" style={{ flexShrink: 0 }} />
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
              <strong><Sparkles size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />Alerta GPS:</strong> clientes que van al día en pagos pero muestran caída brusca de actividad, parada prolongada o eventos críticos en su unidad.
            </li>
            <li>
              <strong><Lock size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />Registro de sesión:</strong> los estados guardados en la Agenda permanecen en la sesión del servidor; el cierre definitivo de acuerdos se consolida en el CRM corporativo.
            </li>
          </ul>
        </article>
      </div>
    </section>
  );
}
