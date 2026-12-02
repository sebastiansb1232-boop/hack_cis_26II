import type {
  AlertasResponse,
  ContratoDetalle,
  EstadoGestion,
  GestionResponse,
  HealthResponse,
  ResumenModelo,
  SpeechIAResponse,
} from "../types/api";

const BASE = import.meta.env.VITE_API_BASE ?? "/api/v1";
const TOKEN_KEY = "millennium_demo_token";
const USER_KEY = "gosti_demo_user";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    detail: string
  ) {
    super(detail);
    this.name = "ApiError";
  }
}

export const auth = {
  getToken: () => sessionStorage.getItem(TOKEN_KEY),
  setToken: (t: string) => sessionStorage.setItem(TOKEN_KEY, t),
  getUser: () => sessionStorage.getItem(USER_KEY),
  setUser: (u: string) => sessionStorage.setItem(USER_KEY, u),
  logout: () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  },
};

type Params = Record<string, string | number | boolean | undefined>;

async function request<T>(
  path: string,
  init: RequestInit = {},
  params: Params = {},
  options: { skipAuthLogout?: boolean } = {}
): Promise<T> {
  const qs = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== "")
      .map(([k, v]) => [k, String(v)])
  ).toString();

  const token = auth.getToken();
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}${qs ? `?${qs}` : ""}`, {
      ...init,
      headers,
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "No se pudo conectar con el servidor de Gosti. Verifica que el backend esté activo."
    );
  }

  if (res.status === 401) {
    if (!options.skipAuthLogout) {
      auth.logout();
      window.dispatchEvent(new CustomEvent("gosti:session-expired"));
    }
    const body = await res.json().catch(() => ({}));
    throw new ApiError(
      401,
      body.code ?? "UNAUTHORIZED",
      body.detail ?? "Tu sesión expiró o no está autorizada. Vuelve a iniciar sesión."
    );
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(
      res.status,
      body.code ?? "UNKNOWN",
      body.detail ?? `Error del servidor (${res.status})`
    );
  }

  return res.json() as Promise<T>;
}

export interface AlertasFilters {
  solo_top20?: boolean;
  carril?: string;
  franja?: string;
  canal?: string;
  alerta_invisible?: boolean;
  solo_protegidos?: boolean;
  motivo_proteccion?: string;
  q?: string;
}

export const api = {
  health: (signal?: AbortSignal) => request<HealthResponse>("/health", { signal }, {}, { skipAuthLogout: true }),

  login: async (username: string, password: string) => {
    const data = await request<{ access_token: string; token_type: string }>(
      "/auth/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      },
      {},
      { skipAuthLogout: true }
    );
    auth.setToken(data.access_token);
    auth.setUser(username);
    return data;
  },

  resumen: (signal?: AbortSignal) => request<ResumenModelo>("/resumen", { signal }),

  alertas: (filters: AlertasFilters = {}, signal?: AbortSignal) =>
    request<AlertasResponse>("/alertas", { signal }, filters as Params),

  contrato: (
    id: string,
    opts: { incluir_trayecto?: boolean; dias?: number } = {},
    signal?: AbortSignal
  ) =>
    request<ContratoDetalle>(
      `/contratos/${encodeURIComponent(id)}`,
      { signal },
      {
        incluir_trayecto: opts.incluir_trayecto,
        dias: opts.dias,
      }
    ),

  registrarGestion: (
    id: string,
    body: {
      estado: EstadoGestion;
      opcion_rescate?: string;
      nota: string;
      agente: string;
    }
  ) =>
    request<GestionResponse>(`/contratos/${encodeURIComponent(id)}/gestion`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  generarSpeechIA: (
    id: string,
    body: {
      opcion_id?: string;
      contexto_gestor?: string;
      tono_objetivo?: string;
    }
  ) =>
    request<SpeechIAResponse>(`/contratos/${encodeURIComponent(id)}/speech-ia`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
};
