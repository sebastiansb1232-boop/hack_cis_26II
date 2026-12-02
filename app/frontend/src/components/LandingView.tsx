import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CalendarCheck,
  Car,
  CreditCard,
  Gauge,
  Lock,
  Route,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Zap,
} from "lucide-react";
import { FlickerGrid } from "./FlickerGrid";
import { GostiCarSprite } from "./GostiCarSprite";
import { GostiLogo } from "./GostiLogo";

interface LandingViewProps {
  onEnterLogin: () => void;
}

type LandingSectionId =
  | "inicio"
  | "como-funciona"
  | "modelo"
  | "privacidad"
  | "cierre";

const NAV_SECTIONS: Array<{ id: LandingSectionId; label: string }> = [
  { id: "inicio", label: "Inicio" },
  { id: "como-funciona", label: "Cómo funciona" },
  { id: "modelo", label: "Modelo" },
  { id: "privacidad", label: "Privacidad" },
];

const SCROLLSPY_SECTIONS: Array<{ id: LandingSectionId; label: string }> = [
  ...NAV_SECTIONS,
  { id: "cierre", label: "Cierre" },
];

export function LandingView({ onEnterLogin }: LandingViewProps) {
  const [activeSection, setActiveSection] =
    useState<LandingSectionId>("inicio");
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);
  const companionLeftRef = useRef<HTMLImageElement | null>(null);
  const companionRightRef = useRef<HTMLImageElement | null>(null);
  const footerImgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastX = "";
    let lastY = "";
    let lastR = "";
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const setVar = (el: HTMLDivElement, name: string, val: string, prev: string) => {
      if (val !== prev) el.style.setProperty(name, val);
      return val;
    };

    const syncTrailOnce = () => {
      const backdrop = backdropRef.current;
      const target =
        activeSection === "inicio"
          ? heroImgRef.current
          : activeSection === "como-funciona" || activeSection === "privacidad"
          ? companionLeftRef.current
          : activeSection === "modelo"
          ? companionRightRef.current
          : footerImgRef.current;

      if (backdrop) {
        const rect = target?.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.height > 0) {
          lastX = setVar(backdrop, "--gosti-x", `${(rect.left + rect.width / 2).toFixed(1)}px`, lastX);
          lastY = setVar(backdrop, "--gosti-y", `${(rect.top + rect.height / 2).toFixed(1)}px`, lastY);
          lastR = setVar(backdrop, "--gosti-r", `${Math.max(85, Math.round(rect.width * 2.4))}px`, lastR);
        } else {
          lastR = setVar(backdrop, "--gosti-r", "0px", lastR);
        }
      }
    };

    if (reducedMotion) {
      syncTrailOnce();
      window.addEventListener("resize", syncTrailOnce);
      return () => window.removeEventListener("resize", syncTrailOnce);
    }

    const tick = () => {
      if (!document.hidden) {
        syncTrailOnce();
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [activeSection]);

  useEffect(() => {
    const updateActiveFromScroll = () => {
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 36;
      if (atBottom) {
        setActiveSection("cierre");
        return;
      }

      const threshold = window.innerHeight * 0.42;
      let current: LandingSectionId = "inicio";
      for (const sec of SCROLLSPY_SECTIONS) {
        const el = document.getElementById(sec.id);
        if (el && el.getBoundingClientRect().top <= threshold) {
          current = sec.id;
        }
      }
      setActiveSection(current);
    };

    updateActiveFromScroll();
    window.addEventListener("scroll", updateActiveFromScroll, { passive: true });
    window.addEventListener("resize", updateActiveFromScroll);
    return () => {
      window.removeEventListener("scroll", updateActiveFromScroll);
      window.removeEventListener("resize", updateActiveFromScroll);
    };
  }, []);

  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>("[data-reveal-id]");
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.getAttribute("data-reveal-id");
          if (id) {
            setRevealed((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
          }
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.15 }
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  function scrollToSection(id: LandingSectionId) {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <div className={`landing-page landing-focus-${activeSection}`}>
      <a href="#contenido-principal" className="skip-link">
        Saltar al contenido principal
      </a>
      <div ref={backdropRef} className="landing-hero-backdrop" aria-hidden="true">
        <FlickerGrid />
        <div className="landing-glow" />
      </div>

      <header className="landing-nav">
        <a
          href="#inicio"
          aria-label="Ir al inicio de Gosti"
          onClick={(e) => {
            e.preventDefault();
            scrollToSection("inicio");
          }}
          style={{ textDecoration: "none" }}
        >
          <GostiLogo variant="dark" size="sm" />
        </a>

        <nav className="landing-links" aria-label="Navegación de inicio">
          {NAV_SECTIONS.map((sec) => (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              aria-current={activeSection === sec.id ? "true" : undefined}
              className={activeSection === sec.id ? "active" : ""}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection(sec.id);
              }}
            >
              {sec.label}
            </a>
          ))}
        </nav>

        <div className="landing-actions">
          <button
            type="button"
            className="landing-btn-primary"
            onClick={onEnterLogin}
          >
            <Lock size={14} aria-hidden="true" />
            Iniciar sesión
          </button>
        </div>
      </header>

      {/* Scrollspy lateral derecho estilo Kandace */}
      <aside className="landing-scrollspy" aria-label="Indicador de sección">
        {SCROLLSPY_SECTIONS.map((sec) => {
          const isActive = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              className={`scrollspy-item ${isActive ? "active" : ""}`}
              aria-current={isActive ? "true" : undefined}
              onClick={() => scrollToSection(sec.id)}
              aria-label={`Ir a ${sec.label}`}
            >
              <span className="scrollspy-label">{sec.label}</span>
              <span className="scrollspy-dot" aria-hidden="true" />
            </button>
          );
        })}
      </aside>

      <main id="contenido-principal" tabIndex={-1}>
        <section
          id="inicio"
          className={`landing-hero landing-focus-block ${
            activeSection === "inicio" ? "is-focused" : "is-dimmed"
          }`}
        >
          <span className="landing-pill">
            <Car size={13} color="#38BDF8" aria-hidden="true" />
            EL DORADO Y ASOCIADOS · RETO MILLENNIUM
          </span>

          <h1 className="landing-title">
            Conoce a <span>Gosti</span>
          </h1>

          <p className="landing-subtitle">
            Inteligencia preventiva para cobranzas en arrendamiento de autos. Anticipa el riesgo de atraso, mejora la contactabilidad sin fatiga y evita el ghosting.
          </p>

          <div
            className={`landing-orb-wrap ${
              activeSection !== "inicio" ? "hero-gosti-exit" : ""
            }`}
          >
            <img
              ref={heroImgRef}
              src="/gosti-hero.png"
              alt="Mascota oficial de Gosti saludando"
              className="landing-hero-img"
            />
          </div>

          <div className="landing-cta-row">
            <button
              type="button"
              className="landing-btn-primary landing-btn-lg"
              onClick={onEnterLogin}
            >
              Ingresar a Gosti
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="landing-btn-outline landing-btn-lg"
              onClick={() => scrollToSection("como-funciona")}
            >
              Descubre cómo funciona
              <ArrowDown size={15} aria-hidden="true" />
            </button>
          </div>

          <div className="landing-context-strip" aria-label="Capacidades de flota vehicular">
            <span className="landing-context-chip">
              <Car size={13} color="#38BDF8" aria-hidden="true" />
              <span>Flota conectada GPS</span>
            </span>
            <span className="landing-context-chip">
              <CalendarCheck size={13} color="#38BDF8" aria-hidden="true" />
              <span>Cuotas semanales</span>
            </span>
            <span className="landing-context-chip">
              <Route size={13} color="#38BDF8" aria-hidden="true" />
              <span>Ruta histórica bajo demanda</span>
            </span>
          </div>
        </section>

      {/* Gosti acompañante alternado ("viene y va"): izquierda en #como-funciona y #privacidad, derecha en #modelo */}
      <div
        className={`gosti-companion gosti-companion-left ${
          activeSection === "como-funciona" || activeSection === "privacidad"
            ? "is-active"
            : ""
        }`}
        aria-hidden="true"
      >
        <img
          ref={companionLeftRef}
          src="/gosti-hero.png"
          alt=""
          className="gosti-companion-img"
        />
      </div>

      <div
        className={`gosti-companion gosti-companion-right ${
          activeSection === "modelo" ? "is-active" : ""
        }`}
        aria-hidden="true"
      >
        <div style={{ transform: "scaleX(-1)" }}>
          <img
            ref={companionRightRef}
            src="/gosti-hero.png"
            alt=""
            className="gosti-companion-img"
          />
        </div>
      </div>

      <section
        id="como-funciona"
        className={`landing-section landing-section-full landing-focus-block ${
          activeSection === "como-funciona" ? "is-focused" : "is-dimmed"
        }`}
      >
        <div className="landing-section-head">
          <span className="landing-pill">MÁS ALLÁ DEL SCORE DE RIESGO</span>
          <h2>No solo predecimos quién se atrasa: perfilamos cómo acompañar cada caso</h2>
        </div>

        <div className="landing-grid">
          <article
            data-reveal-id="card-1"
            className={`landing-feature-card reveal-card reveal-left ${
              revealed["card-1"] ? "is-visible" : ""
            }`}
          >
            <div className="landing-feature-icon">
              <Car size={18} color="#38BDF8" aria-hidden="true" />
            </div>
            <h3>1. Triage Anti-Ghosting en 3 Carriles</h3>
            <p>
              Separa el porqué del riesgo (Salud del Activo, Estrés de Flujo y Telemetría y Control) y aparta fallas técnicas GPS en conductores al día o prepagados para evitar cobranza indebida.
            </p>
          </article>

          <article
            data-reveal-id="card-2"
            className={`landing-feature-card reveal-card reveal-up ${
              revealed["card-2"] ? "is-visible" : ""
            }`}
          >
            <div className="landing-feature-icon">
              <Gauge size={18} color="#38BDF8" aria-hidden="true" />
            </div>
            <h3>2. Semáforo de Fricción Vial y Canal</h3>
            <p>
              Cruza la telemetría histórica de congestión y el día habitual de pago para elegir la franja con menor estrés al volante y decidir entre llamada preventiva o WhatsApp corto de 1 dígito.
            </p>
          </article>

          <article
            data-reveal-id="card-3"
            className={`landing-feature-card reveal-card reveal-right ${
              revealed["card-3"] ? "is-visible" : ""
            }`}
          >
            <div className="landing-feature-icon">
              <UserCheck size={18} color="#38BDF8" aria-hidden="true" />
            </div>
            <h3>3. Perfil Operativo y Guía de Gestión</h3>
            <p>
              Resume cada contrato en un expediente accionable: arquetipo y resiliencia del conductor, motivos explicables, ruta histórica bajo demanda, checklist de servicios en CRM y guion de rescate listo para gestionar.
            </p>
          </article>
        </div>
      </section>

      <section
        id="modelo"
        className={`landing-section landing-section-full landing-focus-block ${
          activeSection === "modelo" ? "is-focused" : "is-dimmed"
        }`}
      >
        <div className="landing-section-head">
          <span className="landing-pill">MODELO DE NEGOCIO E IMPACTO</span>
          <h2>Suscripción mensual por vehículo activo</h2>
          <p className="landing-section-sub">
            Dos días parado rompen la semana del conductor; una sola cuota rescatada a tiempo cubre meses del servicio.
          </p>
        </div>

        <div className="landing-grid landing-grid-plain">
          <article
            data-reveal-id="biz-1"
            className={`landing-feature-card reveal-card reveal-left ${
              revealed["biz-1"] ? "is-visible" : ""
            }`}
          >
            <div className="landing-feature-icon">
              <CreditCard size={18} color="#38BDF8" aria-hidden="true" />
            </div>
            <div className="landing-impact-kpi tabular-nums">SaaS B2B</div>
            <h3>Tarifa por unidad activa</h3>
            <p>
              Modelo mensual escalable al tamaño real de la flota arrendada, sobre los datos de cuotas y telemetría que la operación ya genera, sin hardware adicional.
            </p>
          </article>

          <article
            data-reveal-id="biz-2"
            className={`landing-feature-card reveal-card reveal-up ${
              revealed["biz-2"] ? "is-visible" : ""
            }`}
          >
            <div className="landing-feature-icon">
              <TrendingUp size={18} color="#38BDF8" aria-hidden="true" />
            </div>
            <div className="landing-impact-kpi tabular-nums">Hasta 3.5×</div>
            <h3>Más acierto en el 20% crítico</h3>
            <p>
              Concentra la gestión en el quintil de mayor riesgo por cuota y contrato, capturando alertas tempranas incluso en conductores que venían puntuales.
            </p>
          </article>

          <article
            data-reveal-id="biz-3"
            className={`landing-feature-card reveal-card reveal-right ${
              revealed["biz-3"] ? "is-visible" : ""
            }`}
          >
            <div className="landing-feature-icon">
              <Zap size={18} color="#38BDF8" aria-hidden="true" />
            </div>
            <div className="landing-impact-kpi tabular-nums">−80%</div>
            <h3>Menor carga operativa</h3>
            <p>
              Reemplaza barridos masivos por una agenda priorizada fuera de horas de tráfico, cuidando el tiempo del gestor y la relación con el conductor.
            </p>
          </article>
        </div>
      </section>

      <section
        id="privacidad"
        className={`landing-section landing-section-full landing-privacy-section landing-focus-block ${
          activeSection === "privacidad" ? "is-focused" : "is-dimmed"
        }`}
      >
        <div
          data-reveal-id="privacy"
          className={`landing-privacy-card reveal-card reveal-left ${
            revealed["privacy"] ? "is-visible" : ""
          }`}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
            <div className="landing-feature-icon" style={{ marginBottom: 0 }}>
              <ShieldCheck size={18} color="#38BDF8" aria-hidden="true" />
            </div>
            <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#FFFFFF" }}>
              Privacidad y cumplimiento Ley N.° 29733
            </h2>
          </div>
          <p style={{ margin: 0, color: "#CBD5E1", fontSize: 14, lineHeight: 1.6 }}>
            Gosti opera sobre datos procesados al corte en almacenamiento privado y exige autenticación obligatoria antes de consultar cualquier contrato. Nunca se exponen direcciones ni coordenadas en listados, y ningún silencio GPS se asume como inactividad.
          </p>
        </div>
      </section>

      <section
        id="cierre"
        className={`landing-section landing-closing landing-focus-block ${
          activeSection === "cierre" ? "is-focused" : "is-dimmed"
        }`}
      >
        <h2
          data-reveal-id="closing"
          className={`landing-closing-title reveal-card reveal-up ${
            revealed["closing"] ? "is-visible" : ""
          }`}
        >
          <span>Anticipa el riesgo.</span>
          <br />
          <span className="landing-title-accent">Acompaña a tiempo.</span>
        </h2>
        <p
          data-reveal-id="closing-sub"
          className={`landing-closing-sub reveal-card reveal-up ${
            revealed["closing-sub"] ? "is-visible" : ""
          }`}
        >
          Priorización preventiva y contacto humano para cuidar cada auto arrendado y cada cuota.
        </p>
        <div
          data-reveal-id="closing-cta"
          className={`landing-closing-actions reveal-card reveal-up ${
            revealed["closing-cta"] ? "is-visible" : ""
          }`}
        >
          <button
            type="button"
            className="landing-btn-primary landing-btn-lg"
            onClick={onEnterLogin}
          >
            <span>Ingresar a Gosti</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </section>
      </main>

      {/* Gosti en su carrito sobre el footer: solo visible cuando #cierre está en foco (1 Gosti a la vez) */}
      <div
        className={`landing-footer-track ${
          activeSection === "cierre" ? "is-active" : ""
        }`}
        aria-hidden="true"
      >
        <div className="landing-footer-walker-wrap">
          <span className="gosti-thought-bubble">...</span>
          <GostiCarSprite
            ref={footerImgRef}
            className="landing-footer-walker"
          />
        </div>
      </div>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
          <div className="landing-footer-brand">
            <strong>Gosti</strong> · Anticipa el riesgo. Acompaña a tiempo.
          </div>
          <div className="landing-footer-meta">
            <span>
              Desarrollado por <strong>El Dorado y Asociados</strong>
            </span>
            <span className="landing-footer-sep" aria-hidden="true">
              ·
            </span>
            <span>HACK[CIS] UNI 2026 · Reto Millennium</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
