import { ArrowDown, ArrowRight, Lock, Shield, Sparkles, Wifi } from "lucide-react";
import { GostiLogo } from "./GostiLogo";

interface LandingViewProps {
  onEnterLogin: () => void;
}

export function LandingView({ onEnterLogin }: LandingViewProps) {
  return (
    <div className="landing-page">
      <div className="landing-glow" aria-hidden="true" />

      <header className="landing-nav">
        <a href="#inicio" style={{ textDecoration: "none" }}>
          <GostiLogo variant="dark" size="sm" />
        </a>

        <nav className="landing-links" aria-label="Navegación de inicio">
          <a href="#inicio">Inicio</a>
          <a href="#como-funciona">Cómo funciona</a>
          <a href="#privacidad">Privacidad</a>
        </nav>

        <div className="landing-actions">
          <button
            type="button"
            className="landing-btn-outline"
            onClick={onEnterLogin}
          >
            <Lock size={14} />
            Iniciar sesión
          </button>
          <button
            type="button"
            className="landing-btn-primary"
            onClick={onEnterLogin}
          >
            Ir a la consola
          </button>
        </div>
      </header>

      <main id="inicio" className="landing-hero">
        <span className="landing-pill">
          <Sparkles size={13} color="#38BDF8" />
          EL DORADO Y ASOCIADOS · RETO MILLENNIUM
        </span>

        <h1 className="landing-title">
          Conoce a <span>Gosti</span>
        </h1>

        <p className="landing-subtitle">
          Inteligencia preventiva para cobranzas y gestión de activos. Anticipa el riesgo de atraso, elige el mejor momento para acompañar y evita el ghosting.
        </p>

        <div className="landing-orb-wrap">
          <img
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
            <ArrowRight size={16} />
          </button>
          <a href="#como-funciona" className="landing-btn-outline landing-btn-lg">
            Descubre cómo funciona
            <ArrowDown size={15} />
          </a>
        </div>
      </main>

      <section id="como-funciona" className="landing-section">
        <div className="landing-grid">
          <article className="landing-feature-card">
            <div className="landing-feature-icon">
              <Sparkles size={18} color="#38BDF8" />
            </div>
            <h2>Priorización preventiva (Top 20%)</h2>
            <p>
              Combina historial de pagos y telemetría GPS al corte para detectar contratos en riesgo antes de que superen los 7 días de atraso.
            </p>
          </article>

          <article className="landing-feature-card">
            <div className="landing-feature-icon">
              <Wifi size={18} color="#38BDF8" />
            </div>
            <h2>Semáforo Anti-Ghosting y 3 Carriles</h2>
            <p>
              Separa salud del activo, estrés de flujo y telemetría. Sugiere la franja histórica con menor fricción vial y el guion adecuado de contacto.
            </p>
          </article>

          <article id="privacidad" className="landing-feature-card">
            <div className="landing-feature-icon">
              <Shield size={18} color="#38BDF8" />
            </div>
            <h2>Escudo Anti-Fricción y Ley 29733</h2>
            <p>
              Protege cuotas prepagadas y fallas técnicas al día. Todo acceso a datos exige autenticación obligatoria sin exponer direcciones ni coordenadas en listados.
            </p>
          </article>
        </div>
      </section>

      <div className="landing-footer-track" aria-hidden="true">
        <img
          src="/gosti-mascot.png"
          alt=""
          className="landing-footer-walker"
        />
      </div>

      <footer className="landing-footer">
        <span>Gosti · Anticipa el riesgo. Acompaña a tiempo.</span>
        <span>HACK[CIS] UNI 2026 · Millennium</span>
      </footer>
    </div>
  );
}
