import { useCallback, useEffect, useRef, useState } from "react";
import { api, auth } from "./api/client";
import { AgendaView, type AgendaFiltersState } from "./components/AgendaView";
import { AyudaView } from "./components/AyudaView";
import { CarteraView } from "./components/CarteraView";
import {
  ConsoleTourOverlay,
  loadTourPreferences,
  saveTourPreferences,
  type TourPreferences,
} from "./components/ConsoleTourOverlay";
import { Layout, type NavSection } from "./components/Layout";
import { LandingView } from "./components/LandingView";
import { LoginView } from "./components/LoginView";
import { PerfilView, type OperatorProfile } from "./components/PerfilView";
import { ResumenView } from "./components/ResumenView";
import type {
  AlertaContrato,
  ContratoDetalle,
  GestionHumana,
  HealthResponse,
  ResumenModelo,
} from "./types/api";

export type ThemeMode = "light" | "dark";

function loadInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem("gosti_theme");
    if (saved === "dark" || saved === "light") return saved;
    if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
      return "dark";
    }
  } catch {
    // Usar tema claro por defecto si localStorage no está disponible
  }
  return "light";
}

const DEFAULT_FILTERS: AgendaFiltersState = {
  tab: "por_gestionar",
  carril: "",
  prioridad: "",
  franja: "",
  canal: "",
  soloInvisible: false,
  sortBy: "probabilidad",
};

function loadInitialProfile(): OperatorProfile {
  const fallbackName = auth.getUser() ?? "Gestor Cobranzas";
  try {
    const raw = window.localStorage.getItem("gosti_operator_profile");
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OperatorProfile>;
      return {
        displayName:
          typeof parsed.displayName === "string" && parsed.displayName.trim()
            ? parsed.displayName
            : fallbackName,
        roleTitle:
          typeof parsed.roleTitle === "string" && parsed.roleTitle.trim()
            ? parsed.roleTitle
            : "Gestor de Cobranzas Preventivas",
        defaultShift:
          typeof parsed.defaultShift === "string" ? parsed.defaultShift : "",
        defaultSort:
          parsed.defaultSort === "contactabilidad" || parsed.defaultSort === "prioridad"
            ? parsed.defaultSort
            : "probabilidad",
      };
    }
  } catch {
    // Usar perfil por defecto si localStorage no está disponible
  }
  return {
    displayName: fallbackName,
    roleTitle: "Gestor de Cobranzas Preventivas",
    defaultShift: "",
    defaultSort: "probabilidad",
  };
}

export function App() {
  const [token, setToken] = useState<string | null>(() => auth.getToken());
  const [showLogin, setShowLogin] = useState(false);
  const [viewTransition, setViewTransition] = useState<"idle" | "to-login" | "to-landing">("idle");
  const transitionTimerRef = useRef<number | null>(null);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [section, setSection] = useState<NavSection>("agenda");

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  function transitionToLogin() {
    if (viewTransition !== "idle") return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      setShowLogin(true);
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    setViewTransition("to-login");
    transitionTimerRef.current = window.setTimeout(() => {
      setShowLogin(true);
      setViewTransition("idle");
      window.scrollTo({ top: 0, behavior: "auto" });
    }, 240);
  }

  function transitionToLanding() {
    if (viewTransition !== "idle") return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      setSessionMessage(null);
      setShowLogin(false);
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    setViewTransition("to-landing");
    transitionTimerRef.current = window.setTimeout(() => {
      setSessionMessage(null);
      setShowLogin(false);
      setViewTransition("idle");
      window.scrollTo({ top: 0, behavior: "auto" });
    }, 210);
  }

  // Header & health
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [initialProfile] = useState<OperatorProfile>(() => loadInitialProfile());
  const [profile, setProfile] = useState<OperatorProfile>(initialProfile);

  // Tour visual superpuesto
  const [tourPrefs, setTourPrefs] = useState<TourPreferences>(() => loadTourPreferences());
  const [tourOpen, setTourOpen] = useState(false);
  const hasTriggeredAutoTourRef = useRef(false);

  // Tema claro / oscuro
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem("gosti_theme", theme);
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, [theme]);

  function handleToggleTheme() {
    setTheme((curr) => (curr === "dark" ? "light" : "dark"));
  }

  // Agenda
  const [filters, setFilters] = useState<AgendaFiltersState>(() => ({
    ...DEFAULT_FILTERS,
    franja: initialProfile.defaultShift,
    sortBy: initialProfile.defaultSort,
  }));
  const [agendaItems, setAgendaItems] = useState<AlertaContrato[]>([]);
  const [agendaLoading, setAgendaLoading] = useState(false);
  const [agendaError, setAgendaError] = useState<string | null>(null);

  // Contrato seleccionado (escenario central + panel derecho)
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<ContratoDetalle | null>(
    null
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [showTrayecto, setShowTrayecto] = useState(false);
  const [trayectoDias, setTrayectoDias] = useState<7 | 14>(7);
  const [trayectoLoading, setTrayectoLoading] = useState(false);
  const [trayectoError, setTrayectoError] = useState<string | null>(null);
  const trayectoControllerRef = useRef<AbortController | null>(null);

  // Resumen & Cartera (cartera se carga bajo demanda al entrar en la pestaña)
  const [resumen, setResumen] = useState<ResumenModelo | null>(null);
  const [resumenLoading, setResumenLoading] = useState(false);
  const [resumenError, setResumenError] = useState<string | null>(null);
  const [carteraAlertas, setCarteraAlertas] = useState<AlertaContrato[]>([]);
  const [protegidos, setProtegidos] = useState<AlertaContrato[]>([]);
  const [carteraLoading, setCarteraLoading] = useState(false);
  const [carteraError, setCarteraError] = useState<string | null>(null);

  const [savedForLater, setSavedForLater] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem("gosti_saved_for_later");
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  });

  function handleToggleSaveForLater(idContrato: string) {
    setSavedForLater((curr) => {
      const next = curr.includes(idContrato)
        ? curr.filter((id) => id !== idContrato)
        : [...curr, idContrato];
      try {
        window.localStorage.setItem("gosti_saved_for_later", JSON.stringify(next));
      } catch {
        // Ignorar errores de almacenamiento en navegador
      }
      return next;
    });
  }

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [section]);

  useEffect(() => {
    if (!token) return;
    if (hasTriggeredAutoTourRef.current) return;
    hasTriggeredAutoTourRef.current = true;
    if (!tourPrefs.completedFirstVisit || !tourPrefs.hideOnNextVisit) {
      setSection("agenda");
      setTourOpen(true);
    }
  }, [token, tourPrefs.completedFirstVisit, tourPrefs.hideOnNextVisit]);

  function handleStartTour() {
    setSection("agenda");
    setTourOpen(true);
  }

  function handleCompleteTour(hideOnNextVisit: boolean) {
    const next: TourPreferences = {
      completedFirstVisit: true,
      hideOnNextVisit,
    };
    setTourPrefs(next);
    saveTourPreferences(next);
    setTourOpen(false);
  }

  function handleDismissTour(hideOnNextVisit: boolean) {
    if (!tourPrefs.completedFirstVisit) return;
    const next: TourPreferences = {
      ...tourPrefs,
      hideOnNextVisit,
    };
    setTourPrefs(next);
    saveTourPreferences(next);
    setTourOpen(false);
  }

  function handleSetTourHideOnNextVisit(hide: boolean) {
    const next: TourPreferences = {
      ...tourPrefs,
      hideOnNextVisit: hide,
    };
    setTourPrefs(next);
    saveTourPreferences(next);
  }

  useEffect(() => {
    const onExpired = () => {
      hasTriggeredAutoTourRef.current = false;
      setTourOpen(false);
      setToken(null);
      setShowLogin(true);
      setSelectedId(null);
      setSelectedDetail(null);
      setSessionMessage("Tu sesión expiró. Ingresa nuevamente para continuar.");
    };
    window.addEventListener("gosti:session-expired", onExpired);
    return () => window.removeEventListener("gosti:session-expired", onExpired);
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    api
      .health(controller.signal)
      .then((data) => {
        setHealth(data);
        setHealthError(false);
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setHealthError(true);
      });
    return () => controller.abort();
  }, [token]);

  const fetchResumen = useCallback(() => {
    if (!token) return;
    const controller = new AbortController();
    setResumenLoading(true);
    setResumenError(null);
    api
      .resumen(controller.signal)
      .then((data) => setResumen(data))
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setResumenError(
          err instanceof Error ? err.message : "No se pudo cargar el resumen."
        );
      })
      .finally(() => setResumenLoading(false));
    return () => controller.abort();
  }, [token]);

  function handleSaveProfile(next: OperatorProfile, applyToAgenda: boolean) {
    setProfile(next);
    try {
      window.localStorage.setItem("gosti_operator_profile", JSON.stringify(next));
    } catch {
      // Ignorar errores de almacenamiento
    }
    if (applyToAgenda) {
      setFilters((curr) => ({
        ...curr,
        franja: next.defaultShift,
        sortBy: next.defaultSort,
      }));
    }
  }

  function handleClearSavedForLater() {
    setSavedForLater([]);
    try {
      window.localStorage.removeItem("gosti_saved_for_later");
    } catch {
      // Ignorar errores de almacenamiento
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const fetchAgenda = useCallback(() => {
    if (!token) return;
    const controller = new AbortController();
    setAgendaLoading(true);
    setAgendaError(null);

    const trimmedQuery = debouncedSearch.trim();
    const isProtegidos = filters.tab === "protegidos";
    const wantsAllPriorities =
      filters.prioridad !== "" ||
      filters.tab !== "por_gestionar" ||
      trimmedQuery !== "";

    api
      .alertas(
        isProtegidos
          ? {
              solo_protegidos: true,
              q: trimmedQuery || undefined,
            }
          : {
              solo_top20: !wantsAllPriorities,
              carril: filters.carril || undefined,
              franja: filters.franja || undefined,
              canal: filters.canal || undefined,
              alerta_invisible: filters.soloInvisible ? true : undefined,
              q: trimmedQuery || undefined,
            },
        controller.signal
      )
      .then((res) => {
        setAgendaItems(res.items);
        setSelectedId((curr) =>
          curr && res.items.some((i) => i.id_contrato === curr)
            ? curr
            : res.items[0]?.id_contrato ?? null
        );
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setAgendaError(
          err instanceof Error ? err.message : "No se pudieron cargar las alertas."
        );
      })
      .finally(() => setAgendaLoading(false));

    return () => controller.abort();
  }, [token, filters, debouncedSearch]);

  useEffect(() => {
    if (!token) return;
    return fetchResumen();
  }, [token, fetchResumen]);

  useEffect(() => {
    if (!token) return;
    return fetchAgenda();
  }, [token, fetchAgenda]);

  const fetchCartera = useCallback(() => {
    if (!token) return;
    const controller = new AbortController();
    setCarteraLoading(true);
    setCarteraError(null);
    Promise.all([
      api.alertas({ solo_top20: true }, controller.signal),
      api.alertas({ solo_protegidos: true }, controller.signal),
    ])
      .then(([topRes, protRes]) => {
        setCarteraAlertas(topRes.items);
        setProtegidos(protRes.items);
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setCarteraError(
          err instanceof Error
            ? err.message
            : "No se pudo cargar el detalle de cartera y Escudo."
        );
      })
      .finally(() => setCarteraLoading(false));
    return () => controller.abort();
  }, [token]);

  // Carga diferida de Cartera solo cuando el usuario navega a Cartera
  useEffect(() => {
    if (!token || section !== "cartera") return;
    return fetchCartera();
  }, [token, section, fetchCartera]);

  // Cargar detalle del contrato seleccionado para el escenario visual y panel derecho
  useEffect(() => {
    trayectoControllerRef.current?.abort();
    trayectoControllerRef.current = null;
    setTrayectoLoading(false);

    if (!token || !selectedId) {
      setSelectedDetail(null);
      setDetailError(null);
      setShowTrayecto(false);
      setTrayectoError(null);
      return;
    }
    const controller = new AbortController();
    const summary = agendaItems.find((a) => a.id_contrato === selectedId) ?? null;
    if (summary) setSelectedDetail(summary);
    setDetailLoading(true);
    setDetailError(null);
    setShowTrayecto(false);
    setTrayectoError(null);

    api
      .contrato(selectedId, {}, controller.signal)
      .then((data) => setSelectedDetail(data))
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setDetailError(
          err instanceof Error
            ? err.message
            : "No se pudo cargar el detalle del contrato."
        );
      })
      .finally(() => setDetailLoading(false));

    return () => controller.abort();
  }, [token, selectedId]);

  async function handleLoadTrayecto(dias: 7 | 14) {
    if (!selectedId) return;
    trayectoControllerRef.current?.abort();
    const controller = new AbortController();
    trayectoControllerRef.current = controller;

    setShowTrayecto(true);
    setTrayectoDias(dias);
    setTrayectoLoading(true);
    setTrayectoError(null);
    try {
      const data = await api.contrato(
        selectedId,
        {
          incluir_trayecto: true,
          dias,
        },
        controller.signal
      );
      if (!controller.signal.aborted) {
        setSelectedDetail(data);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError" || controller.signal.aborted) {
        return;
      }
      setTrayectoError(
        err instanceof Error
          ? err.message
          : "No se pudo consultar el recorrido histórico."
      );
    } finally {
      if (!controller.signal.aborted) {
        setTrayectoLoading(false);
      }
    }
  }

  function handleLoginSuccess() {
    setSessionMessage(null);
    setShowLogin(false);
    setToken(auth.getToken());
    setProfile(loadInitialProfile());
    setSection("agenda");
  }

  function handleLogout() {
    trayectoControllerRef.current?.abort();
    trayectoControllerRef.current = null;
    hasTriggeredAutoTourRef.current = false;
    setTourOpen(false);
    auth.logout();
    setToken(null);
    setShowLogin(false);
    setSelectedId(null);
    setSelectedDetail(null);
    setAgendaItems([]);
    setResumen(null);
    setCarteraAlertas([]);
    setProtegidos([]);
    setCarteraError(null);
    setSessionMessage(null);
  }

  function handleGestionSaved(idContrato: string, gestion: GestionHumana) {
    const patchList = (list: AlertaContrato[]) =>
      list.map((item) =>
        item.id_contrato === idContrato
          ? { ...item, gestion_humana: gestion }
          : item
      );
    setAgendaItems(patchList);
    setCarteraAlertas(patchList);
    setProtegidos(patchList);
    setSelectedDetail((prev) =>
      prev && prev.id_contrato === idContrato
        ? { ...prev, gestion_humana: gestion }
        : prev
    );
  }

  function handleSearchChange(q: string) {
    setSearchQuery(q);
    if (q.trim() && section !== "agenda") {
      setSection("agenda");
    }
  }

  if (!token) {
    if (!showLogin && !sessionMessage) {
      return (
        <div className="auth-stage">
          <div
            className={`view-landing-enter ${
              viewTransition === "to-login" ? "view-landing-exit" : ""
            }`}
          >
            <LandingView onEnterLogin={transitionToLogin} />
          </div>
        </div>
      );
    }
    return (
      <div className="auth-stage">
        <div
          className={`view-login-enter ${
            viewTransition === "to-landing" ? "view-login-exit" : ""
          }`}
        >
          <LoginView
            onSuccess={handleLoginSuccess}
            onBack={transitionToLanding}
            sessionMessage={sessionMessage}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
        </div>
      </div>
    );
  }

  const fechaCorte = resumen?.fecha_corte_inferencia ?? "2026-11-01";

  return (
    <div className="view-console-enter">
    <Layout
      activeSection={section}
      onNavigate={setSection}
      searchQuery={searchQuery}
      onSearchChange={handleSearchChange}
      fechaCorte={fechaCorte}
      health={health}
      healthError={healthError}
      username={profile.displayName || auth.getUser() || "Gestor"}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      onLogout={handleLogout}
    >
      {section === "agenda" && (
        <AgendaView
          items={agendaItems}
          loading={agendaLoading}
          error={agendaError}
          searchQuery={searchQuery}
          filters={filters}
          selectedId={selectedId}
          selectedDetail={selectedDetail}
          detailLoading={detailLoading}
          detailError={detailError}
          showTrayecto={showTrayecto}
          trayectoDias={trayectoDias}
          trayectoLoading={trayectoLoading}
          trayectoError={trayectoError}
          resumen={resumen}
          fechaCorte={fechaCorte}
          isMockMode={health?.data_mode === "mock"}
          savedForLater={savedForLater}
          operatorName={profile.displayName}
          onChangeFilters={setFilters}
          onResetFilters={() => {
            setFilters({
              ...DEFAULT_FILTERS,
              franja: profile.defaultShift,
              sortBy: profile.defaultSort,
            });
            setSearchQuery("");
            setDebouncedSearch("");
          }}
          onSelectContract={setSelectedId}
          onToggleSaveForLater={handleToggleSaveForLater}
          onOpenAyuda={() => setSection("ayuda")}
          onStartTour={handleStartTour}
          onLoadTrayecto={handleLoadTrayecto}
          onGestionSaved={handleGestionSaved}
          onRetry={fetchAgenda}
        />
      )}

      {section === "cartera" && (
        <CarteraView
          allAlertas={carteraAlertas}
          protegidos={protegidos}
          resumen={resumen}
          loading={carteraLoading || resumenLoading}
          error={carteraError}
          onRetry={fetchCartera}
          onOpenLaneInAgenda={(carril) => {
            setFilters({
              ...DEFAULT_FILTERS,
              tab: "por_gestionar",
              carril,
            });
            setSection("agenda");
          }}
          onOpenEscudoInAgenda={() => {
            setFilters({
              ...DEFAULT_FILTERS,
              tab: "protegidos",
            });
            setSection("agenda");
          }}
          onSelectContract={(id) => {
            setFilters({
              ...DEFAULT_FILTERS,
              tab: "protegidos",
            });
            setSelectedId(id);
            setSection("agenda");
          }}
        />
      )}

      {section === "resumen" && (
        <ResumenView
          resumen={resumen}
          loading={resumenLoading}
          error={resumenError}
          onRetry={fetchResumen}
        />
      )}

      {section === "ayuda" && (
        <AyudaView fechaCorte={fechaCorte} onStartTour={handleStartTour} />
      )}

      {section === "perfil" && (
        <PerfilView
          profile={profile}
          authUsername={auth.getUser() ?? "Gestor"}
          fechaCorte={fechaCorte}
          health={health}
          healthError={healthError}
          savedCount={savedForLater.length}
          tourCompletedFirstVisit={tourPrefs.completedFirstVisit}
          tourHideOnNextVisit={tourPrefs.hideOnNextVisit}
          theme={theme}
          onSaveProfile={handleSaveProfile}
          onClearSavedForLater={handleClearSavedForLater}
          onSetTourHideOnNextVisit={handleSetTourHideOnNextVisit}
          onStartTour={handleStartTour}
          onChangeTheme={setTheme}
          onLogout={handleLogout}
        />
      )}
    </Layout>
    <ConsoleTourOverlay
      open={tourOpen}
      mandatory={!tourPrefs.completedFirstVisit}
      initialHideOnNextVisit={tourPrefs.hideOnNextVisit}
      onComplete={handleCompleteTour}
      onDismiss={handleDismissTour}
    />
    </div>
  );
}

export default App;
