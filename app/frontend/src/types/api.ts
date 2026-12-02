export type CarrilTriage =
  | "SALUD_ACTIVO"
  | "ESTRES_FLUJO"
  | "TELEMETRIA_CONTROL";

export type ArquetipoId =
  | "ALERTA_EVENTO_CRITICO"
  | "CAIDA_SUBITA_ACTIVIDAD"
  | "ESTRES_LIQUIDEZ"
  | "RIESGO_INCUMPLIMIENTO"
  | "SILENCIO_GPS_RIESGO"
  | "UNIDAD_BLOQUEADA";

export type MotivoProteccion =
  | "PREPAGADO_TOTAL"
  | "PREPAGADO_PARCIAL_SEM45"
  | "SILENCIO_GPS_TECNICO"
  | string;

export type Prioridad = "ALTA" | "MEDIA" | "BAJA" | string;

export type NivelSeveridad = "VERDE" | "AMBAR" | "NARANJA" | "ROJO" | string;

export type EstadoGestion =
  | "pendiente"
  | "contactado"
  | "ticket_tecnico"
  | "reestructuracion"
  | "devolucion_voluntaria"
  | "descartado";

export interface HealthResponse {
  status: string;
  schema_version: string;
  data_mode: "mock" | "real" | string;
}

export interface ResumenPagos {
  atraso_ultima_cuota_dias: number | null;
  pagos_parciales_ultima_cuota: number | null;
  cuotas_fraccionadas_30d: number | null;
  racha_puntual_semanas: number | null;
  cuotas_prepagadas_nov: number | null;
}

export interface PulsoOperativo {
  km_diarios_7d: number | null;
  km_diarios_base_30d: number | null;
  variacion_km_pct: number | null;
  horas_activas_7d: number | null;
  dias_trabajados_7d: number | null;
  max_parada_horas_7d: number | null;
  eventos_salud_7d: string[];
}

export interface ContactoOptimo {
  franja_horaria: string | null;
  canal_sugerido: string | null;
  nivel_friccion_vial?: "BAJA" | "MEDIA" | "ALTA" | "DESCONOCIDA" | string | null;
  pct_tiempo_en_movimiento_franja: number | null;
  dias_con_cobertura_franja: number | null;
  dia_habitual_pago: string | null;
  confianza_ventana: "ALTA" | "MEDIA" | "SIN_VENTANA_CONFIABLE" | string | null;
}

export interface Resiliencia {
  segmento_antiguedad: string;
  cuotas_pagadas: number | null;
  acuerdos_completados: number | null;
  oferta_sugerida: string;
}

export interface GuiaServiciosMillennium {
  requiere_verificacion_crm: boolean;
  servicios_a_verificar_en_crm: string[];
  palanca_anti_ghosting: string;
}

export interface MetaRescate {
  resumen: string;
  km_base_puntual_diario: number | null;
}

export interface OpcionRescate {
  id: string;
  etiqueta: string;
  guion_whatsapp: string;
}

export interface GestionHumana {
  estado: EstadoGestion;
  opcion_rescate?: string | null;
  nota?: string;
  agente?: string;
  updated_at?: string;
}

export interface TrayectoSegmento {
  id: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  tipo: "drive" | "stop" | string;
  distancia_km: number | null;
  duracion_min: number | null;
  velocidad_prom_kmh?: number | null;
  unido_tras_silencio?: boolean;
  puntos?: Array<[number, number]>;
}

export interface TrayectoEvento {
  id: string;
  timestamp_lima: string;
  type: string;
  etiqueta: string;
  posicion?: [number, number];
}

export interface TrayectoHistorico {
  disponible: boolean;
  fecha_corte?: string;
  dias_consultados?: number;
  rango_desde?: string;
  rango_hasta?: string;
  puntos_incluidos?: number;
  max_puntos?: number;
  gps_spike_excluidos?: number;
  nota_privacidad?: string;
  segmentos?: TrayectoSegmento[];
  eventos?: TrayectoEvento[];
}

export interface AlertaContrato {
  id_contrato: string;
  codigo_unidad: string;
  numero_cuota_proxima: number | null;
  tramo_antiguedad: string;
  probabilidad_atraso: number | null;
  en_top_20: boolean;
  alerta_invisible_gps: boolean;
  protegido: boolean;
  motivo_proteccion: MotivoProteccion | null;
  carril_triage: CarrilTriage | string;
  arquetipo_id: ArquetipoId | string;
  arquetipo_etiqueta: string;
  prioridad: Prioridad;
  nivel_severidad?: NivelSeveridad;
  tono_gestion: string;
  estado_gps: "ACTIVO" | "SIN_SENAL" | string;
  bloqueo_activo: boolean;
  dias_sin_senal_7d: number | null;
  resumen_pagos: ResumenPagos;
  pulso_operativo: PulsoOperativo;
  contacto_optimo: ContactoOptimo;
  resiliencia: Resiliencia;
  guia_servicios_millennium: GuiaServiciosMillennium;
  motivos_negocio: string[];
  meta_rescate: MetaRescate;
  opciones_rescate: OpcionRescate[];
  gestion_humana?: GestionHumana;
  trayecto_historico?: TrayectoHistorico;
}

export interface AlertasResponse {
  schema_version: string;
  total: number;
  items: AlertaContrato[];
}

export type ContratoDetalle = AlertaContrato & {
  schema_version?: string;
};

export interface GestionResponse extends GestionHumana {
  schema_version?: string;
  id_contrato: string;
}

export interface SpeechIAResponse {
  schema_version?: string;
  id_contrato: string;
  speech: string;
  origen: "deepseek" | "gemini" | "openai" | "reglas_contextuales";
  modelo: string;
  guardrails_aplicados: string[];
}

export interface ResumenModelo {
  schema_version: string;
  fecha_corte_inferencia: string;
  regla_negocio_activa: string;
  modo_pipeline: string;
  total_contratos_evaluados: number | null;
  total_cuotas_evaluadas: number | null;
  contratos_top_20: number | null;
  alertas_invisibles_gps: number | null;
  escudo_antifriccion: {
    cuotas_prepagadas_csv_cero: number | null;
    contratos_prepagado_total: number | null;
    contratos_prepagado_parcial_sem45: number | null;
    contratos_silencio_gps_tecnico: number | null;
  };
  metricas_validacion: {
    esquema_validacion: string;
    ventana_cortes_historicos: string;
    recall_top20_global_solo_pagos: number | null;
    recall_top20_global_pagos_y_gps: number | null;
    recall_top20_nuevos_solo_pagos: number | null;
    recall_top20_nuevos_pagos_y_gps: number | null;
    roc_auc_solo_pagos: number | null;
    roc_auc_pagos_y_gps: number | null;
    uplift_global_pp: number | null;
    uplift_nuevos_episodios_pp: number | null;
  };
  distribucion_carriles: Record<string, number | null>;
  hallazgo_bonus: {
    titulo: string;
    descripcion: string;
  };
}
