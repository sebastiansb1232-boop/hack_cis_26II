import type { ReactNode } from "react";
import {
  BarChart3,
  Briefcase,
  CalendarClock,
  HelpCircle,
  LogOut,
  Search,
  Settings,
  User,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { HealthResponse } from "../types/api";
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
      <aside className="sidebar" aria-label="Navegación principal">
        <div className="sidebar-top">
          <div style={{ padding: "4px 6px" }}>
            <GostiLogo variant="light" size="sm" showDescriptor />
          </div>

          <nav className="sidebar-nav" aria-label="Secciones de la consola">
            <div className="sidebar-group-label">Operación</div>
            {operNav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${activeSection === item.id ? "active" : ""}`}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon size={17} style={{ flexShrink: 0 }} />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="sidebar-group-label" style={{ marginTop: 12 }}>
              Soporte y cuenta
            </div>
            {accountNav.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${activeSection === item.id ? "active" : ""}`}
                  onClick={() => onNavigate(item.id)}
                >
                  <Icon size={17} style={{ flexShrink: 0 }} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-brand-note" style={{ fontSize: 11.5, color: "var(--text-muted)" }}>
            <strong style={{ color: "var(--text-primary)", display: "block" }}>
              Anticipa el riesgo. Acompaña a tiempo.
            </strong>
            Millennium · El Dorado y Asociados
          </div>
          <button
            type="button"
            className="nav-item"
            onClick={onLogout}
            style={{ color: "var(--danger-text)" }}
          >
            <LogOut size={16} style={{ flexShrink: 0 }} />
            <span>Salir</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-search">
            <Search size={16} className="topbar-search-icon" />
            <input
              type="text"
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
                <X size={14} />
              </button>
            )}
          </div>

          <div className="topbar-meta">
            <span className="badge badge-blue" title="Fecha de corte de los datos analizados">
              Corte: {fechaCorte || "2026-11-01"}
            </span>

            {healthError ? (
              <span className="badge badge-danger" title="Sin respuesta del servidor">
                <WifiOff size={13} />
                Sin conexión
              </span>
            ) : health ? (
              <span
                className="badge badge-success"
                title={`API conectada (${health.data_mode === "mock" ? "datos demo" : "datos reales"})`}
              >
                <Wifi size={13} />
                Conectado · {health.data_mode === "mock" ? "Demo" : "Producción"}
              </span>
            ) : (
              <span className="badge badge-neutral">Verificando...</span>
            )}

            <button
              type="button"
              className="badge badge-neutral"
              style={{ cursor: "pointer" }}
              title="Configurar perfil del gestor"
              onClick={() => onNavigate("perfil")}
            >
              <User size={13} />
              <span>{username || "Gestor"}</span>
            </button>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
