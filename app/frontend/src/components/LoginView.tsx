import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2, Lock, Moon, Sun } from "lucide-react";
import type { ThemeMode } from "../App";
import { ApiError, api } from "../api/client";
import { GostiLogo } from "./GostiLogo";

interface LoginViewProps {
  onSuccess: () => void;
  onBack?: () => void;
  sessionMessage?: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function LoginView({
  onSuccess,
  onBack,
  sessionMessage,
  theme,
  onToggleTheme,
}: LoginViewProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Ingresa tu usuario y contraseña para continuar.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await api.login(username.trim(), password);
      onSuccess();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError("Usuario o contraseña incorrectos. Verifica tus credenciales.");
        } else if (err.status === 0) {
          setError(err.message);
        } else {
          setError(err.message || "No se pudo iniciar sesión.");
        }
      } else {
        setError("Ocurrió un error inesperado al iniciar sesión.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-label="Inicio de sesión en Gosti">
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 4 }}>
          <button
            type="button"
            className="theme-toggle-btn"
            aria-pressed={theme === "dark"}
            aria-label={theme === "dark" ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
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
        </div>

        <div className="login-brand">
          <GostiLogo variant={theme} size="lg" />
          <p className="login-descriptor">Inteligencia preventiva</p>
          <p className="login-tagline">Anticipa el riesgo. Acompaña a tiempo.</p>
        </div>

        {sessionMessage && (
          <div className="alert-banner warn" role="status" aria-live="polite" style={{ marginBottom: 16 }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{sessionMessage}</span>
          </div>
        )}

        {error && (
          <div className="alert-banner danger" role="alert" style={{ marginBottom: 16 }}>
            <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field-group">
            <label htmlFor="gosti-user">Usuario</label>
            <input
              id="gosti-user"
              className="input"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ingresa tu usuario"
              disabled={loading}
            />
          </div>

          <div className="field-group">
            <label htmlFor="gosti-pass">Contraseña</label>
            <div style={{ position: "relative" }}>
              <input
                id="gosti-pass"
                className="input"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Ingresa tu contraseña"
                disabled={loading}
                style={{ paddingRight: 42 }}
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((curr) => !curr)}
                disabled={loading}
                style={{
                  position: "absolute",
                  right: 4,
                  top: "50%",
                  transform: "translateY(-50%)",
                  padding: 6,
                  minHeight: 32,
                }}
              >
                {showPassword ? (
                  <EyeOff size={15} aria-hidden="true" />
                ) : (
                  <Eye size={15} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: "100%", marginTop: 8 }}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 size={16} className="icon-spin" aria-hidden="true" />
                Verificando acceso...
              </>
            ) : (
              <>
                <Lock size={16} aria-hidden="true" />
                Ingresar a Gosti
              </>
            )}
          </button>
        </form>

        <p
          style={{
            marginTop: 20,
            marginBottom: 0,
            fontSize: 12,
            color: "var(--text-muted)",
            textAlign: "center",
          }}
        >
          El Dorado y Asociados · Reto Millennium
        </p>

        {onBack && (
          <div style={{ marginTop: 12, textAlign: "center" }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onBack}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Volver al inicio
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
