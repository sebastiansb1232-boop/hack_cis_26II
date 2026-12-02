import { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Briefcase,
  CalendarClock,
  ClipboardCheck,
  Clock,
  Compass,
  HelpCircle,
  Lock,
  MapPin,
  Shield,
  Sparkles,
} from "lucide-react";
import type { NavSection } from "./Layout";

interface AyudaViewProps {
  fechaCorte: string;
  onNavigate?: (section: NavSection) => void;
}

type AnatomyZoneId = "sidebar" | "topbar" | "bandejas" | "tabla" | "expediente";

interface AnatomyZone {
  id: AnatomyZoneId;
  pin: string;
  titulo: string;
  resumenCorto: string;
  detalle: string;
  dondeEsta: string;
  accionClave: string;
}

const ANATOMY_ZONES: AnatomyZone[] = [
  {
    id: "sidebar",
    pin: "1",
    titulo: "Menú lateral y cuenta",
    resumenCorto: "Agenda, Cartera, Resumen, Guía y Perfil",
    detalle:
      "Cambia entre la operación diaria (Agenda), la vista por carriles (Cartera), las métricas ejecutivas (Resumen) y la configuración de tu turno (Mi perfil).",
    dondeEsta: "Columna izquierda fija en escritorio (barra superior en móvil).",
    accionClave: "Configura tu franja habitual en Mi perfil para filtrar tu turno al iniciar.",
  },
  {
    id: "topbar",
    pin: "2",
    titulo: "Buscador, corte y estado",
    resumenCorto: "Búsqueda instantánea + conexión + fecha de corte",
    detalle:
      "Busca cualquier contrato (CLI...) o unidad desde cualquier vista. Muestra la fecha de corte oficial de los datos, el estado de conexión con el backend y acceso directo a tu perfil.",
    dondeEsta: "Barra superior fija sobre el área de trabajo.",
    accionClave: "Si ves «Sin conexión», valida tu red antes de registrar gestiones.",
  },
  {
    id: "bandejas",
    pin: "3",
    titulo: "Bandejas y filtros de turno",
    resumenCorto: "Por gestionar · Para luego · Protegidos",
    detalle:
      "Separa la cola diaria en tres listas excluyentes y permite combinar filtros por Carril, Canal, Franja horaria, Solo alerta GPS y orden por riesgo o contactabilidad.",
    dondeEsta: "Parte superior de Agenda de trabajo.",
    accionClave: "Filtra por tu franja activa y ordena por «Mejor contactabilidad» al iniciar llamadas.",
  },
  {
    id: "tabla",
    pin: "4",
    titulo: "Cola priorizada y Semáforo",
    resumenCorto: "Riesgo %, carril, situación y fricción vial",
    detalle:
      "Lista paginada (navegable con clic o teclado usando Tab + Enter) con el riesgo estimado, carril de triage, Semáforo de Contactabilidad (Baja/Alta fricción) y estado de gestión.",
    dondeEsta: "Tabla central en Agenda (tarjetas táctiles en móvil).",
    accionClave: "Prioriza filas con «Baja fricción» para llamadas y usa WhatsApp corto en «Alta fricción».",
  },
  {
    id: "expediente",
    pin: "5",
    titulo: "Expediente activo (3 pestañas)",
    resumenCorto: "Gestionar · Actividad y Mapa · CRM y Motivos",
    detalle:
      "Panel completo del contrato seleccionado: guiones copiables y formulario de registro (Gestionar), mapa histórico bajo demanda 7d/14d y pulso operativo (Actividad y Mapa), y factores SHAP + verificación CRM (CRM y Motivos).",
    dondeEsta: "Debajo de la tabla en Agenda de trabajo.",
    accionClave: "Usa «Guardar para luego» si el cliente está fuera de su ventana óptima.",
  },
];

export function AyudaView({ fechaCorte, onNavigate }: AyudaViewProps) {
  const [activeZone, setActiveZone] = useState<AnatomyZoneId>("bandejas");
  const currentZone =
    ANATOMY_ZONES.find((z) => z.id === activeZone) ?? ANATOMY_ZONES[0];

  const isZone = (id: AnatomyZoneId) => activeZone === id;

  return (
    <section aria-label="Guía visual del panel operativo y criterios de uso">
      <div className="page-header" style={{ alignItems: "center" }}>
        <div>
          <h1 className="page-title">Guía visual del panel</h1>
          <p className="page-subtitle">
            Mapa interactivo de la consola operativa, flujo diario de cobranza preventiva y reglas de integridad GPS.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="badge badge-blue">Corte de datos: {fechaCorte}</span>
          {onNavigate && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onNavigate("agenda")}
            >
              <CalendarClock size={14} aria-hidden="true" />
              <span>Ir a Agenda</span>
            </button>
          )}
        </div>
      </div>

      {/* Flujo operativo en 4 pasos */}
      <div className="guide-flow-grid" role="region" aria-label="Flujo operativo en 4 pasos">
        <article className="card kpi-accent-blue guide-step-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span className="guide-step-num">01</span>
            <CalendarClock size={16} color="var(--gosti-blue)" aria-hidden="true" />
          </div>
          <h2 style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>
            Filtra tu bandeja y turno
          </h2>
          <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", flex: 1 }}>
            Trabaja primero sobre <strong>Por gestionar (Top 20%)</strong>. Nunca cobres en la bandeja <strong>Protegidos</strong>.
          </p>
          {onNavigate && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ justifyContent: "flex-start", paddingLeft: 0 }}
              onClick={() => onNavigate("agenda")}
            >
              <span>Abrir bandejas</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          )}
        </article>

        <article className="card kpi-accent-amber guide-step-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span className="guide-step-num">02</span>
            <Briefcase size={16} color="#D97706" aria-hidden="true" />
          </div>
          <h2 style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>
            Lee carril y Semáforo vial
          </h2>
          <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", flex: 1 }}>
            El carril define el enfoque (vehículo, flujo o GPS) y el Semáforo indica si conviene llamar o enviar WhatsApp corto.
          </p>
          {onNavigate && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ justifyContent: "flex-start", paddingLeft: 0 }}
              onClick={() => onNavigate("cartera")}
            >
              <span>Ver 3 carriles</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          )}
        </article>

        <article className="card kpi-accent-indigo guide-step-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span className="guide-step-num">03</span>
            <MapPin size={16} color="#4F46E5" aria-hidden="true" />
          </div>
          <h2 style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>
            Revisa pulso y mapa 7d/14d
          </h2>
          <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", flex: 1 }}>
            En <strong>Actividad y Mapa</strong> valida kilometraje, paradas y trayectos separados por silencio sin imputar ceros.
          </p>
          {onNavigate && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ justifyContent: "flex-start", paddingLeft: 0 }}
              onClick={() => onNavigate("resumen")}
            >
              <span>Ver métricas globales</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          )}
        </article>

        <article className="card kpi-accent-emerald guide-step-card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span className="guide-step-num">04</span>
            <ClipboardCheck size={16} color="#059669" aria-hidden="true" />
          </div>
          <h2 style={{ margin: 0, fontSize: 14.5, fontWeight: 700 }}>
            Copia guion y registra
          </h2>
          <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)", flex: 1 }}>
            Verifica elegibilidad en el CRM interno de Millennium y guarda el resultado de tu gestión en la sesión.
          </p>
          {onNavigate && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ justifyContent: "flex-start", paddingLeft: 0 }}
              onClick={() => onNavigate("perfil")}
            >
              <span>Ajustar mi turno</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          )}
        </article>
      </div>

      {/* Anatomía interactiva de la consola */}
      <section
        className="card"
        style={{ padding: 18, marginBottom: 16 }}
        aria-label="Anatomía interactiva del panel de administración"
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            marginBottom: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Compass size={17} color="var(--gosti-blue)" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Anatomía visual del panel (selecciona una zona)
            </h2>
          </div>
          <span className="badge badge-neutral">
            Zona activa: {currentZone.pin}. {currentZone.titulo}
          </span>
        </div>

        <div className="console-anatomy">
          {/* Diagrama esquemático interactivo */}
          <div className="anatomy-wireframe">
            <button
              type="button"
              aria-pressed={isZone("sidebar")}
              className={`anatomy-hotspot ${isZone("sidebar") ? "active" : ""}`}
              onClick={() => setActiveZone("sidebar")}
            >
              <span className="anatomy-hotspot-title">
                <span className="anatomy-pin">1</span>
                <span>Sidebar</span>
              </span>
              <span className="anatomy-hotspot-sub">
                Agenda · Cartera · Resumen · Guía · Perfil · Salir
              </span>
            </button>

            <div className="anatomy-main">
              <button
                type="button"
                aria-pressed={isZone("topbar")}
                className={`anatomy-hotspot ${isZone("topbar") ? "active" : ""}`}
                onClick={() => setActiveZone("topbar")}
              >
                <span className="anatomy-hotspot-title">
                  <span className="anatomy-pin">2</span>
                  <span>Barra superior</span>
                </span>
                <span className="anatomy-hotspot-sub">
                  Buscador CLI/Unidad · Fecha de corte · Estado En línea · Usuario
                </span>
              </button>

              <button
                type="button"
                aria-pressed={isZone("bandejas")}
                className={`anatomy-hotspot ${isZone("bandejas") ? "active" : ""}`}
                onClick={() => setActiveZone("bandejas")}
              >
                <span className="anatomy-hotspot-title">
                  <span className="anatomy-pin">3</span>
                  <span>Bandejas y filtros combinables</span>
                </span>
                <span className="anatomy-hotspot-sub">
                  Por gestionar · Para luego · Protegidos + Carril / Canal / Franja / Alerta GPS
                </span>
              </button>

              <button
                type="button"
                aria-pressed={isZone("tabla")}
                className={`anatomy-hotspot ${isZone("tabla") ? "active" : ""}`}
                onClick={() => setActiveZone("tabla")}
              >
                <span className="anatomy-hotspot-title">
                  <span className="anatomy-pin">4</span>
                  <span>Cola priorizada y Semáforo</span>
                </span>
                <span className="anatomy-hotspot-sub">
                  Tabla paginada con Riesgo %, Prioridad, Carril, Baja/Alta fricción y Gestión
                </span>
              </button>

              <button
                type="button"
                aria-pressed={isZone("expediente")}
                className={`anatomy-hotspot ${isZone("expediente") ? "active" : ""}`}
                onClick={() => setActiveZone("expediente")}
              >
                <span className="anatomy-hotspot-title">
                  <span className="anatomy-pin">5</span>
                  <span>Expediente activo del contrato</span>
                </span>
                <span className="anatomy-hotspot-sub">
                  Gestionar (speech + registro) · Actividad y Mapa (7d/14d) · CRM y Motivos
                </span>
              </button>
            </div>
          </div>

          {/* Leyenda interactiva + ficha de detalle */}
          <div className="anatomy-legend">
            {ANATOMY_ZONES.map((zone) => {
              const active = zone.id === activeZone;
              return (
                <button
                  key={zone.id}
                  type="button"
                  aria-pressed={active}
                  className={`anatomy-step-btn ${active ? "active" : ""}`}
                  onClick={() => setActiveZone(zone.id)}
                >
                  <span className="anatomy-pin">{zone.pin}</span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <strong style={{ fontSize: 13 }}>{zone.titulo}</strong>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      {zone.resumenCorto}
                    </span>
                  </span>
                </button>
              );
            })}

            <div
              className="alert-banner info"
              role="region"
              aria-live="polite"
              aria-label={`Detalle de ${currentZone.titulo}`}
              style={{ marginTop: 4, flexDirection: "column", gap: 6 }}
            >
              <strong style={{ fontSize: 13 }}>
                {currentZone.pin}. {currentZone.titulo}
              </strong>
              <span style={{ fontSize: 12.5 }}>{currentZone.detalle}</span>
              <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                <strong>Ubicación:</strong> {currentZone.dondeEsta}
              </span>
              <span style={{ fontSize: 12, color: "#1D4ED8", fontWeight: 600 }}>
                Tip operativo: {currentZone.accionClave}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Referencia visual de carriles y semáforo + Semáforo de Contactabilidad */}
      <div className="dashboard-2col">
        <article
          className="card kpi-accent-blue"
          style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BookOpen size={17} color="var(--gosti-blue)" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Referencia visual: Carriles y distintivos
            </h2>
          </div>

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

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 4 }}>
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
            <Clock size={17} color="#4F46E5" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Semáforo de Contactabilidad (histórico al {fechaCorte})
            </h2>
          </div>
          <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
            Estima la fricción vial por franja histórica (no es ubicación en vivo) para evitar rechazos y fatiga de cobranza:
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
              Franja de conducción intensa o tráfico denso. Evita llamar para prevenir corte o bloqueo.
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
            <Shield size={17} color="#059669" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Integridad GPS y Privacidad (Ley N.° 29733)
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
            <HelpCircle size={17} color="#D97706" aria-hidden="true" />
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
              Glosario y métricas clave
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
              <strong><BarChart3 size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} aria-hidden="true" />Recall@20% y Uplift:</strong> proporción de atrasos ≥ 7 días capturados dentro del Top 20% priorizado y mejora obtenida al sumar señales GPS.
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
