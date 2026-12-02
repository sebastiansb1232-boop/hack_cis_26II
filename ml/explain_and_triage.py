"""Explicabilidad SHAP, 3 Carriles, 6 Arquetipos, Escudo Anti-Fricción y Capa Post-Modelo (v1.5)."""
from __future__ import annotations

import math
from typing import Any, NamedTuple

import lightgbm as lgb
import numpy as np
import pandas as pd
import shap

from ml.config_loader import ReglasCobranza
from ml.features_gps import COMMERCIAL_BLOCKS


def _clean_number(val: Any, digits: int = 2) -> float | None:
    """Convierte NaN/None a None (JSON null) y redondea valores finitos."""
    if val is None or pd.isna(val):
        return None
    fval = float(val)
    if not math.isfinite(fval):
        return None
    return round(fval, digits)


def _safe_int(val: Any, default: int = 0) -> int:
    """Convierte valores numéricos opcionales a int sin fallar ante NaN/None."""
    if val is None or pd.isna(val):
        return default
    return int(round(float(val)))


def _compute_shap_matrix(
    model: lgb.LGBMClassifier,
    X: pd.DataFrame,
) -> np.ndarray:
    """Devuelve matriz (n_samples, n_features) de valores SHAP para la clase positiva."""
    explainer = shap.TreeExplainer(model)
    raw = explainer.shap_values(X)
    if isinstance(raw, list):
        arr = np.asarray(raw[1], dtype=float)
    else:
        arr = np.asarray(raw, dtype=float)
        if arr.ndim == 3:
            arr = arr[:, :, 1]
    return arr


def _build_motivos_negocio(
    shap_row: np.ndarray,
    feature_row: pd.Series,
    feature_cols: list[str],
    plantillas: dict[str, str],
    top_n: int = 3,
) -> list[str]:
    """Traduce los Top `top_n` factores SHAP a explicaciones legibles en español."""
    order = np.argsort(-np.abs(shap_row), kind="mergesort")[:top_n]
    motivos: list[str] = []
    for idx in order:
        col = feature_cols[int(idx)]
        impact = float(shap_row[int(idx)])
        label = plantillas.get(col, col.replace("_", " ").capitalize())
        val = _clean_number(feature_row.get(col), digits=2)
        efecto = "incrementa el riesgo" if impact >= 0 else "mitiga el riesgo"
        if val is None:
            motivos.append(f"{label}: sin dato disponible ({efecto}).")
        else:
            motivos.append(f"{label}: {val:g} ({efecto}).")
    return motivos


def _is_al_dia_en_pagos(row: pd.Series, max_atraso_al_dia: float) -> bool:
    """Determina si el contrato llega al corte sin atrasos ni cuotas abiertas."""
    impagas = _safe_int(row.get("cuotas_impagas_abiertas"))
    atraso_ult = row.get("atraso_ultima_cuota_dias")
    atraso_ok = pd.isna(atraso_ult) or float(atraso_ult) <= max_atraso_al_dia
    return impagas == 0 and atraso_ok


def _is_silencio_gps_tecnico(row: pd.Series, rules: ReglasCobranza) -> bool:
    """Contrato al día con falla técnica/offline sostenido sin señales de manipulación."""
    if not _is_al_dia_en_pagos(row, rules.umbrales.max_atraso_al_dia_dias):
        return False
    if _safe_int(row.get("conteo_manipulacion_14d")) > 0:
        return False
    if _safe_int(row.get("flag_bloqueo_activo_7d")) == 1:
        return False
    falla_tec = _safe_int(row.get("conteo_falla_tecnica_gps_14d"))
    max_offline = row.get("max_offline_horas_14d")
    offline_alto = (
        pd.notna(max_offline)
        and float(max_offline) >= rules.umbrales.offline_tecnico_horas
    )
    return falla_tec > 0 or offline_alto


def _assign_carril_and_arquetipo(
    row: pd.Series,
    rules: ReglasCobranza,
    is_silencio_tecnico: bool = False,
) -> tuple[str, str]:
    """Asigna (carril_triage, arquetipo_id) respetando prioridad v1.5/v1.7."""
    u = rules.umbrales
    bloqueo = _safe_int(row.get("flag_bloqueo_activo_7d")) == 1
    if bloqueo:
        return "TELEMETRIA_CONTROL", "UNIDAD_BLOQUEADA"

    manip = _safe_int(row.get("conteo_manipulacion_14d"))
    desconexion = _safe_int(row.get("conteo_desconexion_14d"))
    max_offline = row.get("max_offline_horas_14d")
    offline_riesgo = (
        not is_silencio_tecnico
        and pd.notna(max_offline)
        and float(max_offline) >= u.offline_tecnico_horas
    )
    if desconexion > 0 or manip >= 1000 or offline_riesgo:
        return "TELEMETRIA_CONTROL", "SILENCIO_GPS_RIESGO"

    estado_gps = str(row.get("estado_gps", "SIN_SENAL"))
    if estado_gps != "SIN_SENAL":
        crash_7d = _safe_int(row.get("conteo_crash_7d"))
        if crash_7d > 0:
            return "SALUD_ACTIVO", "ALERTA_EVENTO_CRITICO"

        max_parada = row.get("max_parada_horas_7d")
        bat_min = row.get("bateria_ext_min_7d")
        var_km = row.get("variacion_km_pct")
        eventos_salud = _safe_int(row.get("conteo_eventos_salud_14d"))

        parada_larga = pd.notna(max_parada) and float(max_parada) >= u.parada_larga_horas
        bat_baja = pd.notna(bat_min) and float(bat_min) <= u.bateria_baja_volt
        caida_subita = pd.notna(var_km) and float(var_km) <= u.caida_km_alerta_pct
        if parada_larga or bat_baja or caida_subita or eventos_salud > 0:
            return "SALUD_ACTIVO", "CAIDA_SUBITA_ACTIVIDAD"

    pagos_parciales = row.get("pagos_parciales_ultima_cuota")
    frac_30d = _safe_int(row.get("cuotas_fraccionadas_30d"))
    frac_curso = _safe_int(row.get("flag_fraccionada_en_curso"))
    tiene_liquidez = (
        (pd.notna(pagos_parciales) and float(pagos_parciales) > 1.0)
        or frac_30d > 0
        or frac_curso == 1
    )
    if tiene_liquidez:
        return "ESTRES_FLUJO", "ESTRES_LIQUIDEZ"

    return "ESTRES_FLUJO", "RIESGO_INCUMPLIMIENTO"


def _prioridad_label(prob: float, rules: ReglasCobranza) -> str:
    if prob >= rules.umbrales.riesgo_alto_prob:
        return "ALTA"
    if prob >= rules.umbrales.riesgo_medio_prob:
        return "MEDIA"
    return "BAJA"


def _severidad_label(
    prob: float,
    rules: ReglasCobranza,
    row: pd.Series | None = None,
    arquetipo_id: str = "",
    protegido: bool = False,
    alerta_invisible: bool = False,
) -> str:
    """Clasifica severidad compuesta (Pagos + GPS) en Verde / Ámbar / Naranja / Rojo."""
    if protegido:
        return "VERDE"
    u = rules.umbrales
    is_frag = False
    has_caida_25 = False
    has_caida_30 = False
    bloqueo = False
    if row is not None:
        bloqueo = _safe_int(row.get("flag_bloqueo_activo_7d")) == 1
        pagos_parc = row.get("pagos_parciales_ultima_cuota")
        is_frag = (
            (pd.notna(pagos_parc) and float(pagos_parc) > 1.0)
            or _safe_int(row.get("cuotas_fraccionadas_30d")) > 0
            or _safe_int(row.get("flag_fraccionada_en_curso")) == 1
        )
        var_km = row.get("variacion_km_pct")
        if pd.notna(var_km):
            has_caida_25 = float(var_km) <= -25.0
            has_caida_30 = float(var_km) <= -30.0

    if (
        bloqueo
        or arquetipo_id in {"UNIDAD_BLOQUEADA", "ALERTA_EVENTO_CRITICO"}
        or (is_frag and has_caida_25)
        or prob >= u.severidad_rojo_prob
    ):
        return "ROJO"
    if is_frag or has_caida_30 or prob >= u.severidad_naranja_prob:
        return "NARANJA"
    if alerta_invisible or prob >= u.severidad_ambar_prob:
        return "AMBAR"
    return "VERDE"


def _tramo_antiguedad_info(antiguedad: Any) -> tuple[str, str]:
    """Devuelve (segmento_antiguedad, tramo_antiguedad_legible)."""
    if pd.isna(antiguedad) or float(antiguedad) <= 12:
        return "NUEVO_1_12", "1-12 (0-3 meses)"
    if float(antiguedad) <= 52:
        return "CONSOLIDADO_13_52", "13-52 (3-12 meses)"
    return "VETERANO_53_PLUS", "53+ (>12 meses)"


def _build_resumen_pagos(row: pd.Series) -> dict[str, Any]:
    return {
        "atraso_ultima_cuota_dias": _clean_number(row.get("atraso_ultima_cuota_dias"), digits=1),
        "pagos_parciales_ultima_cuota": _safe_int(row.get("pagos_parciales_ultima_cuota"), default=0),
        "cuotas_fraccionadas_30d": _safe_int(row.get("cuotas_fraccionadas_30d"), default=0),
        "racha_puntual_semanas": _safe_int(row.get("racha_puntual_semanas"), default=0),
        "cuotas_prepagadas_nov": _safe_int(row.get("cuotas_futuras_prepagadas"), default=0),
    }


def _build_pulso_operativo(row: pd.Series, estado_gps: str) -> dict[str, Any]:
    if estado_gps == "SIN_SENAL":
        return {
            "km_diarios_7d": None,
            "km_diarios_base_30d": None,
            "variacion_km_pct": None,
            "horas_activas_7d": None,
            "dias_trabajados_7d": None,
            "max_parada_horas_7d": None,
            "eventos_salud_7d": [],
        }
    raw_ev = row.get("eventos_salud_7d_lista")
    eventos_salud = list(raw_ev) if isinstance(raw_ev, (list, tuple)) else []
    dias_trab = row.get("dias_trabajados_7d")
    return {
        "km_diarios_7d": _clean_number(row.get("km_diarios_7d"), digits=2),
        "km_diarios_base_30d": _clean_number(row.get("km_diarios_base_30d"), digits=2),
        "variacion_km_pct": _clean_number(row.get("variacion_km_pct"), digits=2),
        "horas_activas_7d": _clean_number(row.get("horas_activas_7d"), digits=2),
        "dias_trabajados_7d": _safe_int(dias_trab) if pd.notna(dias_trab) else None,
        "max_parada_horas_7d": _clean_number(row.get("max_parada_horas_7d"), digits=2),
        "eventos_salud_7d": eventos_salud,
    }


def _build_meta_rescate(row: pd.Series, estado_gps: str) -> dict[str, Any]:
    if estado_gps == "SIN_SENAL":
        return {
            "resumen": "Sin señal GPS suficiente para calcular brecha operativa frente a línea base de 30 días.",
            "km_base_puntual_diario": None,
        }
    km_7d = _clean_number(row.get("km_diarios_7d"), digits=1)
    km_30d = _clean_number(row.get("km_diarios_base_30d"), digits=1)
    if km_7d is not None and km_30d is not None and km_30d > 0:
        resumen = (
            f"Brecha frente a su línea base puntual: {km_7d} km/día actuales "
            f"vs. {km_30d} km/día habituales."
        )
    else:
        resumen = "Línea base operativa en construcción con la telemetría disponible."
    return {
        "resumen": resumen,
        "km_base_puntual_diario": km_30d,
    }


class _BlockCandidate(NamedTuple):
    fric_rank: int
    pct_mov: float
    peak_rank: int
    order_idx: int
    label: str
    cov_days: int
    friccion: str


def _sin_ventana_contacto(dia_habitual: str, confianza: str) -> dict[str, Any]:
    return {
        "franja_horaria": "SIN_VENTANA_CONFIABLE",
        "canal_sugerido": "WHATSAPP_CORTO_1_DIGITO",
        "nivel_friccion_vial": None,
        "pct_tiempo_en_movimiento_franja": None,
        "dias_con_cobertura_franja": 0,
        "dia_habitual_pago": dia_habitual,
        "confianza_ventana": confianza,
    }


def _build_contacto_optimo(
    row: pd.Series,
    estado_gps: str,
    rules: ReglasCobranza,
) -> dict[str, Any]:
    """Semáforo Anti-Ghosting: Franja Histórica + Fricción Vial híbrida (telemetría + Lima)."""
    dia_habitual = str(row.get("dia_habitual_pago") or "Miércoles")
    u = rules.umbrales
    max_offline = row.get("max_offline_horas_14d")
    offline_prolongado = pd.notna(max_offline) and float(max_offline) >= u.offline_tecnico_horas

    if estado_gps == "SIN_SENAL" or offline_prolongado:
        return _sin_ventana_contacto(
            dia_habitual,
            confianza="SIN_GPS" if estado_gps == "SIN_SENAL" else "BAJA",
        )

    ref_lima = rules.referencia_trafico_lima
    peak_blocks = set(ref_lima.bloques_hora_punta)
    candidates: list[_BlockCandidate] = []

    for order_idx, (key, label, _, _) in enumerate(COMMERCIAL_BLOCKS):
        cov_days = _safe_int(row.get(f"dias_cov_bloque_{key}"), default=0)
        pct_mov = row.get(f"pct_mov_bloque_{key}")
        if cov_days < u.min_dias_cobertura_ventana or pd.isna(pct_mov):
            continue

        pct_val = float(pct_mov)
        vel_prom = row.get(f"vel_prom_drive_bloque_{key}")
        ev_fric = _safe_int(row.get(f"eventos_friccion_bloque_{key}"), default=0)

        vel_congestion = (
            pd.notna(vel_prom)
            and ref_lima.velocidad_congestion_min_kmh <= float(vel_prom) <= ref_lima.velocidad_congestion_max_kmh
        )
        en_hora_punta = label in peak_blocks
        mov_en_hora_punta = en_hora_punta and (pct_val >= u.umbral_movimiento_llamada_pct)

        friccion = "ALTA" if (vel_congestion or ev_fric > 0 or mov_en_hora_punta) else "BAJA"
        candidates.append(
            _BlockCandidate(
                fric_rank=0 if friccion == "BAJA" else 1,
                pct_mov=pct_val,
                peak_rank=1 if en_hora_punta else 0,
                order_idx=order_idx,
                label=label,
                cov_days=cov_days,
                friccion=friccion,
            )
        )

    if not candidates:
        return _sin_ventana_contacto(dia_habitual, confianza="BAJA")

    best = min(candidates)
    confianza = "ALTA" if best.cov_days >= u.dias_cobertura_alta_ventana else "MEDIA"
    canal = (
        "LLAMADA_PREVENTIVA"
        if (best.friccion == "BAJA" and best.pct_mov < u.umbral_movimiento_llamada_pct)
        else "WHATSAPP_CORTO_1_DIGITO"
    )
    return {
        "franja_horaria": best.label,
        "canal_sugerido": canal,
        "nivel_friccion_vial": best.friccion,
        "pct_tiempo_en_movimiento_franja": round(best.pct_mov, 2),
        "dias_con_cobertura_franja": best.cov_days,
        "dia_habitual_pago": dia_habitual,
        "confianza_ventana": confianza,
    }


def _build_resiliencia(
    row: pd.Series,
    arquetipo_id: str,
    rules: ReglasCobranza,
) -> dict[str, Any]:
    """Clasifica resiliencia condicionada al par (segmento_antiguedad, arquetipo_id)."""
    segmento, _ = _tramo_antiguedad_info(row.get("antiguedad_cuota"))
    oferta = (
        rules.ofertas_resiliencia_por_arquetipo.get(segmento, {}).get(arquetipo_id)
        or rules.ofertas_resiliencia.get(segmento)
        or "Reprogramación preventiva + Meta de Rescate"
    )
    return {
        "segmento_antiguedad": segmento,
        "cuotas_pagadas": _safe_int(row.get("cuotas_pagadas"), default=0),
        "acuerdos_completados": _safe_int(row.get("acuerdos_completados"), default=0),
        "oferta_sugerida": oferta,
    }


def _build_guia_servicios(arquetipo_id: str, rules: ReglasCobranza) -> dict[str, Any]:
    cfg = rules.guia_servicios_por_arquetipo.get(arquetipo_id)
    if cfg is not None:
        return {
            "requiere_verificacion_crm": True,
            "servicios_a_verificar_en_crm": list(cfg.servicios_a_verificar_en_crm),
            "palanca_anti_ghosting": cfg.palanca_anti_ghosting,
        }
    return {
        "requiere_verificacion_crm": True,
        "servicios_a_verificar_en_crm": [
            "Verificar elegibilidad de beneficios vigentes del contrato en el CRM interno"
        ],
        "palanca_anti_ghosting": "Validar contexto operativo del conductor antes de proponer cobranza.",
    }


def _build_opciones_rescate(
    arquetipo_id: str,
    cli: str,
    unidad: str,
    rules: ReglasCobranza,
) -> list[dict[str, str]]:
    arq_cfg = rules.arquetipos.get(arquetipo_id)
    if arq_cfg and arq_cfg.opciones_rescate:
        return [
            {
                "id": opt.id,
                "etiqueta": opt.etiqueta,
                "guion_whatsapp": opt.guion_whatsapp.format(
                    codigo_unidad=unidad or cli,
                    codigo_cliente=cli,
                ),
            }
            for opt in arq_cfg.opciones_rescate
        ]
    return [
        {
            "id": "WHATSAPP_CORTO_1_DIGITO",
            "etiqueta": "Guion WhatsApp corto de 1 dígito (baja fricción)",
            "guion_whatsapp": rules.guion_whatsapp_corto_1_digito.format(
                codigo_unidad=unidad or cli,
                codigo_cliente=cli,
            ),
        }
    ]


def build_triage_and_explanations(
    score_df: pd.DataFrame,
    model: lgb.LGBMClassifier,
    feature_cols: list[str],
    rules: ReglasCobranza,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Genera lista unificada `items` (schema_version 1.5) y distribución de carriles Top 20%."""
    df = score_df.reset_index(drop=True).copy()
    shap_matrix = _compute_shap_matrix(model, df[feature_cols])

    # Identificar protección del Escudo Anti-Fricción antes de asignar Top 20%
    motivos_prot: list[str | None] = []
    hard_protected_mask: list[bool] = []
    for _, row in df.iterrows():
        if _safe_int(row.get("flag_todas_prepagadas")) == 1:
            motivos_prot.append("PREPAGADO_TOTAL")
            hard_protected_mask.append(True)
        elif _is_silencio_gps_tecnico(row, rules):
            motivos_prot.append("SILENCIO_GPS_TECNICO")
            hard_protected_mask.append(True)
        elif _safe_int(row.get("cuotas_futuras_prepagadas")) > 0:
            motivos_prot.append("PREPAGADO_PARCIAL_SEM45")
            hard_protected_mask.append(False)
        else:
            motivos_prot.append(None)
            hard_protected_mask.append(False)

    # Top 20% calculado solo sobre Contratos no bloqueados por cobranza dura
    n_total = len(df)
    top_k = max(1, round(n_total * rules.umbrales.top_riesgo_frac))
    eligible_indices = [i for i, is_hard in enumerate(hard_protected_mask) if not is_hard]
    eligible_sorted = sorted(
        eligible_indices,
        key=lambda i: (-float(df.iloc[i]["probabilidad"]), str(df.iloc[i]["codigo_cliente"])),
    )
    top_risk_indices = set(eligible_sorted[:top_k])

    items: list[dict[str, Any]] = []
    distribucion_carriles: dict[str, int] = {
        "SALUD_ACTIVO": 0,
        "ESTRES_FLUJO": 0,
        "TELEMETRIA_CONTROL": 0,
    }

    for idx, row in df.iterrows():
        i = int(idx)
        cli = str(row["codigo_cliente"])
        unidad = str(row.get("codigo_unidad", ""))
        motivo_prot = motivos_prot[i]
        protegido = motivo_prot is not None
        prob = 0.0 if motivo_prot == "PREPAGADO_TOTAL" else round(float(row["probabilidad"]), 6)
        en_top_20 = i in top_risk_indices
        estado_gps = str(row.get("estado_gps", "SIN_SENAL"))
        bloqueo_activo = _safe_int(row.get("flag_bloqueo_activo_7d")) == 1

        carril, arquetipo_id = _assign_carril_and_arquetipo(
            row,
            rules,
            is_silencio_tecnico=(motivo_prot == "SILENCIO_GPS_TECNICO"),
        )
        if en_top_20:
            distribucion_carriles[carril] = distribucion_carriles.get(carril, 0) + 1

        arq_cfg = rules.arquetipos.get(arquetipo_id)
        arquetipo_etiqueta = arq_cfg.etiqueta if arq_cfg else arquetipo_id.replace("_", " ").title()
        tono_gestion = arq_cfg.tono_gestion if arq_cfg else "Gestión preventiva"

        antiguedad = row.get("antiguedad_cuota")
        _, tramo_antiguedad = _tramo_antiguedad_info(antiguedad)
        num_cuota_prox = (_safe_int(antiguedad, default=0) + 1) if pd.notna(antiguedad) else 1

        al_dia = _is_al_dia_en_pagos(row, rules.umbrales.max_atraso_al_dia_dias)
        atraso_ult = row.get("atraso_ultima_cuota_dias")
        sin_mora_7d = al_dia or (pd.notna(atraso_ult) and float(atraso_ult) < 7.0)
        var_km_val = row.get("variacion_km_pct")
        max_par_val = row.get("max_parada_horas_7d")
        bat_val = row.get("bateria_ext_min_7d")
        deterioro_gps = (
            (pd.notna(var_km_val) and float(var_km_val) <= -25.0)
            or (pd.notna(max_par_val) and float(max_par_val) >= rules.umbrales.parada_larga_horas)
            or _safe_int(row.get("conteo_eventos_salud_14d")) > 0
            or (pd.notna(bat_val) and float(bat_val) <= rules.umbrales.bateria_baja_volt)
            or _safe_int(row.get("conteo_desconexion_14d")) > 0
        )
        alerta_invisible = en_top_20 and sin_mora_7d and (estado_gps != "SIN_SENAL") and deterioro_gps
        contacto_optimo = _build_contacto_optimo(row, estado_gps, rules)
        resiliencia = _build_resiliencia(row, arquetipo_id, rules)
        guia_servicios = _build_guia_servicios(arquetipo_id, rules)
        motivos_negocio = _build_motivos_negocio(
            shap_row=shap_matrix[i],
            feature_row=row,
            feature_cols=feature_cols,
            plantillas=rules.plantillas_shap,
            top_n=3,
        )
        meta_rescate = _build_meta_rescate(row, estado_gps)
        opciones_rescate = _build_opciones_rescate(
            arquetipo_id=arquetipo_id,
            cli=cli,
            unidad=unidad,
            rules=rules,
        )

        dias_sin_7d = row.get("dias_sin_senal_7d")
        dias_sin_val = _safe_int(dias_sin_7d) if pd.notna(dias_sin_7d) else None

        items.append(
            {
                "id_contrato": cli,
                "codigo_unidad": unidad,
                "numero_cuota_proxima": num_cuota_prox,
                "tramo_antiguedad": tramo_antiguedad,
                "probabilidad_atraso": prob,
                "en_top_20": bool(en_top_20),
                "alerta_invisible_gps": bool(alerta_invisible),
                "protegido": bool(protegido),
                "motivo_proteccion": motivo_prot,
                "carril_triage": carril,
                "arquetipo_id": arquetipo_id,
                "arquetipo_etiqueta": arquetipo_etiqueta,
                "prioridad": _prioridad_label(prob, rules),
                "nivel_severidad": _severidad_label(
                    prob,
                    rules,
                    row=row,
                    arquetipo_id=arquetipo_id,
                    protegido=protegido,
                    alerta_invisible=alerta_invisible,
                ),
                "tono_gestion": tono_gestion,
                "estado_gps": estado_gps,
                "bloqueo_activo": bool(bloqueo_activo),
                "dias_sin_senal_7d": dias_sin_val,
                "resumen_pagos": _build_resumen_pagos(row),
                "pulso_operativo": _build_pulso_operativo(row, estado_gps),
                "contacto_optimo": contacto_optimo,
                "resiliencia": resiliencia,
                "guia_servicios_millennium": guia_servicios,
                "motivos_negocio": motivos_negocio,
                "meta_rescate": meta_rescate,
                "opciones_rescate": opciones_rescate,
            }
        )

    items.sort(key=lambda item: (-item["probabilidad_atraso"], item["id_contrato"]))
    return items, distribucion_carriles
