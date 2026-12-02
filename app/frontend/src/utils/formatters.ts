import type { EstadoGestion, NivelSeveridad } from "../types/api";

export const CARRIL_META: Record<
  string,
  {
    titulo: string;
    descripcion: string;
    arquetipos: Array<{ id: string; titulo: string; detalle: string }>;
  }
> = {
  SALUD_ACTIVO: {
    titulo: "Salud del Activo",
    descripcion:
      "Contratos que venían bien o al día, pero muestran señales físicas o de incidente en el vehículo (paradas largas, batería baja o posible siniestro).",
    arquetipos: [
      {
        id: "ALERTA_EVENTO_CRITICO",
        titulo: "Posible incidente crítico",
        detalle:
          "Alerta de impacto reciente (Crash Detection) sin bloqueo activo. Verificar estado del conductor y protocolo de siniestros antes de cobrar.",
      },
      {
        id: "CAIDA_SUBITA_ACTIVIDAD",
        titulo: "Caída súbita de actividad",
        detalle:
          "Pagos al día pero caída brusca de recorrido, parada prolongada o batería baja. Ofrecer apoyo preventivo o taller.",
      },
    ],
  },
  ESTRES_FLUJO: {
    titulo: "Estrés de Flujo",
    descripcion:
      "Señales en los pagos que anticipan falta de liquidez o acumulación de atraso, aunque el vehículo siga trabajando.",
    arquetipos: [
      {
        id: "ESTRES_LIQUIDEZ",
        titulo: "Estrechez de liquidez",
        detalle:
          "Completó cuota en varios abonos parciales o usó fraccionamiento mientras sigue operando. Ideal para acuerdo temprano.",
      },
      {
        id: "RIESGO_INCUMPLIMIENTO",
        titulo: "Atraso sostenido",
        detalle:
          "Atraso acumulado junto con caída operativa persistente. Requiere plan formal con supervisor o salida ordenada.",
      },
    ],
  },
  TELEMETRIA_CONTROL: {
    titulo: "Telemetría y Control",
    descripcion:
      "Unidades sin reporte GPS junto a atraso en cuotas, o vehículos con bloqueo activo que requieren regularización.",
    arquetipos: [
      {
        id: "SILENCIO_GPS_RIESGO",
        titulo: "Sin señal con riesgo de pago",
        detalle:
          "Pérdida de señal o desconexión de energía junto con señales de atraso. Priorizar revisión técnica sin asumir inactividad.",
      },
      {
        id: "UNIDAD_BLOQUEADA",
        titulo: "Unidad bloqueada",
        detalle:
          "El sensor indica bloqueo activo. Gestionar ruta de regularización y desbloqueo; no ofrecer soporte de taller.",
      },
    ],
  },
};

export const ARQUETIPO_LABELS: Record<string, string> = {
  ALERTA_EVENTO_CRITICO: "Posible incidente crítico",
  CAIDA_SUBITA_ACTIVIDAD: "Caída súbita de actividad",
  ESTRES_LIQUIDEZ: "Estrechez de liquidez",
  RIESGO_INCUMPLIMIENTO: "Atraso sostenido",
  SILENCIO_GPS_RIESGO: "Sin señal con riesgo",
  UNIDAD_BLOQUEADA: "Unidad bloqueada",
};

export const CANAL_LABELS: Record<string, string> = {
  LLAMADA_PREVENTIVA: "Llamada preventiva",
  WHATSAPP_CORTO_1_DIGITO: "WhatsApp corto (1 dígito)",
  NO_CONTACTAR_COBRANZA: "No contactar por cobranza",
};

export const ESTADO_GESTION_LABELS: Record<EstadoGestion, string> = {
  pendiente: "Pendiente",
  contactado: "Contactado",
  ticket_tecnico: "Ticket técnico",
  reestructuracion: "Reestructuración",
  devolucion_voluntaria: "Devolución voluntaria",
  descartado: "Descartado",
};

export interface SeveridadMeta {
  nivel: "VERDE" | "AMBAR" | "NARANJA" | "ROJO";
  etiqueta: string;
  descripcion: string;
  toneClass: "sev-verde" | "sev-ambar" | "sev-naranja" | "sev-rojo";
}

export const SEVERIDAD_META: Record<
  "VERDE" | "AMBAR" | "NARANJA" | "ROJO",
  SeveridadMeta
> = {
  ROJO: {
    nivel: "ROJO",
    etiqueta: "Severidad Rojo",
    descripcion: "Riesgo crítico (≥ 80%): requiere intervención preventiva prioritaria.",
    toneClass: "sev-rojo",
  },
  NARANJA: {
    nivel: "NARANJA",
    etiqueta: "Severidad Naranja",
    descripcion: "Riesgo alto (65%–79%): gestionar antes del vencimiento semanal.",
    toneClass: "sev-naranja",
  },
  AMBAR: {
    nivel: "AMBAR",
    etiqueta: "Severidad Ámbar",
    descripcion: "Riesgo moderado (35%–64%): seguimiento preventivo según franja.",
    toneClass: "sev-ambar",
  },
  VERDE: {
    nivel: "VERDE",
    etiqueta: "Severidad Verde",
    descripcion: "Riesgo bajo (< 35%): comportamiento estable o protegido.",
    toneClass: "sev-verde",
  },
};

export function formatSeveridad(
  nivel?: NivelSeveridad | null,
  probabilidad?: number | null
): SeveridadMeta {
  if (nivel === "ROJO" || nivel === "NARANJA" || nivel === "AMBAR" || nivel === "VERDE") {
    return SEVERIDAD_META[nivel];
  }
  const p = typeof probabilidad === "number" && !Number.isNaN(probabilidad) ? probabilidad : 0;
  if (p >= 0.8) return SEVERIDAD_META.ROJO;
  if (p >= 0.65) return SEVERIDAD_META.NARANJA;
  if (p >= 0.35) return SEVERIDAD_META.AMBAR;
  return SEVERIDAD_META.VERDE;
}

export const PROTECCION_META: Record<
  string,
  { titulo: string; alcance: string; accion: string }
> = {
  PREPAGADO_TOTAL: {
    titulo: "Prepagado total (2/2 cuotas)",
    alcance: "Cubre las dos cuotas del período 2–15 de noviembre (probabilidad 0.0%).",
    accion: "No contactar por cobranza durante toda la quincena.",
  },
  PREPAGADO_PARCIAL_SEM45: {
    titulo: "Prepagado parcial (solo semana 45)",
    alcance:
      "Solo 1 de 2 cuotas está adelantada (semana 45 en 0.0%). La cuota de semana 46 sigue activa en evaluación.",
    accion: "Evitar cobro en semana 45 y monitorear únicamente semana 46.",
  },
  SILENCIO_GPS_TECNICO: {
    titulo: "Falla técnica GPS (pagos al día)",
    alcance:
      "Pérdida de señal satelital o desconexión sin indicios de manipulación en cliente puntual.",
    accion: "Derivar exclusivamente a soporte técnico GPS; no gestionar cobranza.",
  },
};

export const EVENTO_HUMANO_LABELS: Array<{ match: RegExp; texto: string }> = [
  {
    match: /crash detection/i,
    texto: "Alerta de posible impacto o siniestro (Crash Detection)",
  },
  {
    match: /bateria baja/i,
    texto: "Alerta de batería externa baja en el vehículo",
  },
  {
    match: /stop_duration/i,
    texto: "La unidad registró una parada prolongada durante el período analizado",
  },
  {
    match: /offline_duration/i,
    texto: "Período sin transmisión de datos GPS (revisar cobertura o equipo)",
  },
  {
    match: /unplugged|energ[ií]a externa desconectada/i,
    texto: "Desconexión detectada en alimentación externa del equipo GPS",
  },
  {
    match: /posible manipulacion/i,
    texto: "Alerta técnica de posible manipulación del rastreador",
  },
  {
    match: /error de satelite/i,
    texto: "Falla técnica de señal satelital reportada por el equipo",
  },
  {
    match: /idle_duration/i,
    texto: "Tiempo prolongado detenido con motor/unidad activa (congestión o espera)",
  },
  {
    match: /frenado brusco/i,
    texto: "Eventos de frenado brusco asociados a tráfico denso",
  },
  {
    match: /aceleracion brusca/i,
    texto: "Eventos de aceleración brusca registrados en ruta",
  },
];

export function formatCarril(carril: string | null | undefined): string {
  if (!carril) return "Sin clasificar";
  return CARRIL_META[carril]?.titulo ?? carril;
}

export function formatArquetipo(
  id: string | null | undefined,
  fallback?: string | null
): string {
  if (id && ARQUETIPO_LABELS[id]) return ARQUETIPO_LABELS[id];
  return fallback || id || "Sin clasificar";
}

export function formatCanal(canal: string | null | undefined): string {
  if (!canal) return "Sin sugerencia";
  return CANAL_LABELS[canal] ?? canal;
}

export function formatFranja(franja: string | null | undefined): string {
  if (!franja || franja === "SIN_VENTANA_CONFIABLE") {
    return "Sin ventana confiable";
  }
  return franja;
}

export function formatEstadoGestion(estado?: EstadoGestion | string | null): string {
  if (!estado) return "Pendiente";
  return ESTADO_GESTION_LABELS[estado as EstadoGestion] ?? estado;
}

export function formatEventoHumano(raw: string): string {
  for (const rule of EVENTO_HUMANO_LABELS) {
    if (rule.match.test(raw)) return rule.texto;
  }
  return raw;
}

export function formatPercent(
  value: number | null | undefined,
  decimals = 0,
  nullText = "Pendiente de ingesta GPS"
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return nullText;
  }
  return `${(value * 100).toFixed(decimals)}%`;
}

export function formatSignedPercent(
  value: number | null | undefined,
  decimals = 1,
  nullText = "Pendiente de ingesta GPS"
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return nullText;
  }
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(decimals)}%`;
}

export function formatNumber(
  value: number | null | undefined,
  suffix = "",
  decimals = 1,
  nullText = "Pendiente de ingesta GPS"
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return nullText;
  }
  const formatted = Number.isInteger(value)
    ? String(value)
    : value.toFixed(decimals);
  return suffix ? `${formatted} ${suffix}` : formatted;
}

export function formatMetricRatio(
  value: number | null | undefined,
  nullText = "Pendiente de ingesta GPS"
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return nullText;
  }
  return `${(value * 100).toFixed(2)}%`;
}
