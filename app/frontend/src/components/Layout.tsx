import type { ReactNode } from "react";
import {
  BarChart3,
  Briefcase,
  CalendarClock,
  HelpCircle,
  LogOut,
  Moon,
  Search,
  Settings,
  Sun,
  User,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { HealthResponse } from "../types/api";
import type { ThemeMode } from "../App";
import { GostiLogo } from "./GostiLogo";

export type NavSection = "agenda" | "cartera" | "resumen" | "ayuda" | "perfil";

interface LayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  fechaCorte: string;
  health: HealthResponse | null;
  healthError: boolean;
  username: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLogout: () => void;
  children: ReactNode;
}

export function Layout({
  activeSection,
  onNavigate,
  searchQuery,
  onSearchChange,
  fechaCorte,
  health,
  healthError,
  username,
  theme,
  onToggleTheme,
  onLogout,
  children,
}: LayoutProps) {
  const operNav: Array<{ id: NavSection; label: string; icon: typeof CalendarClock }> = [
    { id: "agenda", label: "Agenda de trabajo", icon: CalendarClock },
    { id: "cartera", label: "Cartera de contratos", icon: Briefcase },
    { id: "resumen", label: "Resumen de cartera", icon: BarChart3 },
  ];

  const accountNav: Array<{ id: NavSection; label: string; icon: typeof HelpCircle }> = [
    { id: "ayuda", label: "Guía de uso", icon: HelpCircle },
    { id: "perfil", label: "Mi perfil", icon: Settings },
  ];

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>
      <aside className="sidebar" data-tour="sidebar" aria-label="Navegación principal">
        <div className="sidebar-top">
          <div style={{ padding: "4px 6px" }}>
            <GostiLogo variant={theme} size="sm" showDescriptor />
          </div>

          <nav className="sidebar-nav" aria-label="Secciones de la consola">
            <div className="sidebar-group-label">Operación</div>
            {operNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  className={`nav-item ${isActive ? "active" : ""}`}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon size={17} style={{ flexShrink: 0 }} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="sidebar-group-label" style={{ marginTop: 12 }}>
              Soporte y cuenta
            </div>
            {accountNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  className={`nav-item ${isActive ? "active" : ""}`}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon size={17} style={{ flexShrink: 0 }} aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div
            className="sidebar-brand-note"
            style={{
              padding: "0 6px",
              fontSize: 11.5,
              lineHeight: 1.35,
              color: "var(--text-muted)",
            }}
          >
            <strong style={{ color: "var(--text-primary)", display: "block" }}>
              Anticipa el riesgo.
              <br />
              Acompaña a tiempo.
            </strong>
            <span style={{ display: "block", marginTop: 4, fontSize: 11 }}>
              Millennium · El Dorado y Asociados
            </span>
          </div>
          <button
            type="button"
            className="nav-item"
            onClick={onLogout}
            style={{ color: "var(--danger-text)" }}
          >
            <LogOut size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>Salir</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar" data-tour="topbar">
          <div className="topbar-search" role="search">
            <Search size={16} className="topbar-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="input"
              aria-label="Buscar cliente o unidad"
              placeholder="Buscar por cliente (CLI...) o unidad..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              style={{ paddingRight: searchQuery ? 32 : 11 }}
            />
            {searchQuery && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Limpiar búsqueda"
                onClick={() => onSearchChange("")}
                style={{
                  position: "absolute",
                  right: 4,
                  top: "50%",
                  transform: "translateY(-50%)",
                  padding: 4,
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="topbar-meta">
            <span className="badge badge-blue" title="Fecha de corte de los datos analizados">
              Corte: {fechaCorte || "2026-11-01"}
            </span>

            {healthError ? (
              <span className="badge badge-danger" title="Sin respuesta del servidor">
                <span className="status-dot status-dot-offline" aria-hidden="true" />
                <WifiOff size={13} aria-hidden="true" />
                Sin conexión
              </span>
            ) : health ? (
              <span
                className="badge badge-success"
                title={`Servicio conectado (${health.data_mode === "mock" ? "entorno de demostración" : "producción"})`}
              >
                <span className="status-dot status-dot-online" aria-hidden="true" />
                <Wifi size={13} aria-hidden="true" />
                En línea
              </span>
            ) : (
              <span className="badge badge-neutral">Verificando...</span>
            )}

            <button
              type="button"
              className="theme-toggle-btn"
              aria-pressed={theme === "dark"}
              aria-label={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
              title={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
              onClick={onToggleTheme}
            >
              {theme === "dark" ? (
                <>
                  <Sun size={13} aria-hidden="true" />
                  <span>Claro</span>
                </>
              ) : (
                <>
                  <Moon size={13} aria-hidden="true" />
                  <span>Oscuro</span>
                </>
              )}
            </button>

            <button
              type="button"
              className="badge badge-neutral"
              style={{ cursor: "pointer" }}
              title="Configurar perfil del gestor"
              aria-label={`Abrir perfil de ${username || "Gestor"}`}
              onClick={() => onNavigate("perfil")}
            >
              <User size={13} aria-hidden="true" />
              <span>{username || "Gestor"}</span>
            </button>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="page-content">
          {children}
        </main>
      </div>
    </div>
  );
}
