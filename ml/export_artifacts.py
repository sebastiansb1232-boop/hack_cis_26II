"""Exportación determinista de artefactos de salida del Rol 2 (schema_version 1.5)."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pandas as pd

def _default_hallazgo_bonus(modo: str) -> dict[str, str]:
    sufijo = (
        "Cruce con telemetría GPS activo en esta corrida."
        if modo == "PAGOS_Y_GPS"
        else "Cruce con eventos de la API GPS pendiente de completar tras la ingesta."
    )
    return {
        "titulo": "Paradoja de antigüedad (>12 meses) y señal temprana del pago fragmentado",
        "descripcion": (
            "En el Excel/CSV oficial, la tasa de atraso >=7 días crece 2.5x tras el primer año "
            "(10.25% en cuotas 1–12 vs. 25.83% en cuotas 53+) y dividir una cuota en >1 pago "
            f"multiplica el riesgo semanal de 18.56% a 46.55%. {sufijo}"
        ),
    }


def export_predictions_csv(
    score_df: pd.DataFrame,
    template_path: str | Path,
    output_csv_path: str | Path,
) -> pd.DataFrame:
    """Genera el CSV oficial respetando exactamente el orden y columnas de la plantilla (492 Contratos)."""
    template = pd.read_csv(template_path)
    expected_cols = ["codigo_cliente", "fecha_corte", "probabilidad"]
    if list(template.columns) != expected_cols:
        raise ValueError(
            f"Columnas inesperadas en plantilla: {list(template.columns)} != {expected_cols}"
        )

    prob_map = score_df.set_index("codigo_cliente")["probabilidad"].to_dict()
    out = template[["codigo_cliente", "fecha_corte"]].copy()
    out["probabilidad"] = out["codigo_cliente"].map(prob_map)

    if len(out) != len(template):
        raise ValueError(f"Conteo de filas inválido: {len(out)} != {len(template)}")
    if out["probabilidad"].isna().any():
        missing = out[out["probabilidad"].isna()]["codigo_cliente"].tolist()[:5]
        raise ValueError(f"Hay clientes sin probabilidad predicha: {missing}")
    if ((out["probabilidad"] < 0.0) | (out["probabilidad"] > 1.0)).any():
        raise ValueError("Existen probabilidades fuera del rango [0, 1].")
    if out["codigo_cliente"].duplicated().any():
        raise ValueError("Existen códigos de cliente duplicados en el CSV de salida.")

    output_path = Path(output_csv_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(output_path, index=False)
    return out


def _write_json(path: Path, payload: dict[str, Any]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False, allow_nan=False),
        encoding="utf-8",
    )
    return path


def _compute_delta_cambio_regla(
    serving_dir: Path,
    contratos_top_20: int,
    total_protegidos: int,
    distribucion_carriles: dict[str, int],
) -> dict[str, Any] | None:
    """Compara la corrida actual contra `resumen_modelo.json` v1.5 previo si existe."""
    prev_path = serving_dir / "resumen_modelo.json"
    if not prev_path.exists():
        return None
    try:
        prev = json.loads(prev_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if prev.get("schema_version") != "1.5" or "distribucion_carriles" not in prev:
        return None

    prev_carriles = prev.get("distribucion_carriles", {})
    prev_top20 = int(prev.get("contratos_top_20", 0))
    prev_escudo = prev.get("escudo_antifriccion", {})
    prev_protegidos = (
        int(prev_escudo.get("contratos_prepagado_total", 0))
        + int(prev_escudo.get("contratos_prepagado_parcial_sem45", 0))
        + int(prev_escudo.get("contratos_silencio_gps_tecnico", 0))
    )

    delta_por_carril = {
        k: int(distribucion_carriles.get(k, 0)) - int(prev_carriles.get(k, 0))
        for k in ("SALUD_ACTIVO", "ESTRES_FLUJO", "TELEMETRIA_CONTROL")
    }
    return {
        "delta_contratos_top_20": int(contratos_top_20) - prev_top20,
        "delta_total_protegidos": int(total_protegidos) - prev_protegidos,
        "delta_por_carril": delta_por_carril,
    }


def attach_cuota_predictions_to_items(
    items: list[dict[str, Any]],
    score_cuota_df: pd.DataFrame | None,
) -> list[dict[str, Any]]:
    """Enriquecimiento aditivo v1.5: adjunta predicción por Cuota (Entregable 2) a cada Contrato."""
    if score_cuota_df is None or score_cuota_df.empty:
        return items

    by_client: dict[str, list[dict[str, Any]]] = {}
    ordered = score_cuota_df.sort_values(["codigo_cliente", "fecha_esperada", "n_cuota"])
    for row in ordered.itertuples(index=False):
        cli = str(row.codigo_cliente).strip()
        fecha_str = (
            str(row.fecha_esperada_str)
            if hasattr(row, "fecha_esperada_str")
            else pd.Timestamp(row.fecha_esperada).strftime("%Y-%m-%d")
        )
        by_client.setdefault(cli, []).append(
            {
                "n_cuota": int(row.n_cuota),
                "fecha_esperada": fecha_str,
                "horizonte_semana": int(row.horizonte_semana),
                "probabilidad": round(float(row.probabilidad), 6),
                "en_top_20_cuotas": bool(row.en_top_20_cuotas),
                "prepagada": bool(int(row.cuota_ya_pagada_al_corte) == 1),
            }
        )

    for item in items:
        cli = str(item.get("id_contrato") or item.get("codigo_cliente") or "").strip()
        cuotas = by_client.get(cli, [])
        item["prediccion_cuotas"] = {
            "elegible_entregable_2": len(cuotas) > 0,
            "cuotas": cuotas,
        }
    return items


def export_serving_bundle(
    items: list[dict[str, Any]],
    distribucion_carriles: dict[str, int],
    val_summary: dict[str, Any],
    serving_dir: str | Path,
    regla_negocio_activa: str = "R1_BASE",
    hallazgo_bonus: dict[str, Any] | None = None,
    cuota_summary: dict[str, Any] | None = None,
) -> dict[str, Path]:
    """Exporta los 2 contratos JSON unificados (`schema_version: 1.5`) en `serving_dir`."""
    serving = Path(serving_dir)
    fecha_corte = val_summary.get("fecha_corte", "2026-11-01")
    modo = val_summary.get("modo_modelo", "BASELINE_SOLO_PAGOS")

    # Eliminar archivo obsoleto de v1.2 si existiera en la carpeta de serving
    legacy_prot = serving / "contratos_protegidos.json"
    if legacy_prot.exists():
        legacy_prot.unlink()

    contratos_top_20 = sum(1 for item in items if item.get("en_top_20"))
    alertas_invisibles = sum(1 for item in items if item.get("alerta_invisible_gps"))
    prep_total = sum(1 for item in items if item.get("motivo_proteccion") == "PREPAGADO_TOTAL")
    prep_parcial = sum(
        1 for item in items if item.get("motivo_proteccion") == "PREPAGADO_PARCIAL_SEM45"
    )
    sil_tec = sum(1 for item in items if item.get("motivo_proteccion") == "SILENCIO_GPS_TECNICO")
    cuotas_prep_csv_cero = sum(
        int((item.get("resumen_pagos") or {}).get("cuotas_prepagadas_nov", 0))
        for item in items
        if item.get("motivo_proteccion") == "PREPAGADO_TOTAL"
    )
    total_protegidos = prep_total + prep_parcial + sil_tec

    delta_cambio_regla = _compute_delta_cambio_regla(
        serving_dir=serving,
        contratos_top_20=contratos_top_20,
        total_protegidos=total_protegidos,
        distribucion_carriles=distribucion_carriles,
    )

    alertas_payload = {
        "schema_version": "1.5",
        "fecha_corte": fecha_corte,
        "items": items,
    }
    alertas_path = _write_json(serving / "alertas_cobranza.json", alertas_payload)

    resumen_payload = {
        "schema_version": "1.5",
        "fecha_corte_inferencia": fecha_corte,
        "regla_negocio_activa": regla_negocio_activa,
        "modo_pipeline": modo,
        "total_contratos_evaluados": len(items),
        "total_cuotas_evaluadas": len(items) * 2,
        "contratos_top_20": contratos_top_20,
        "alertas_invisibles_gps": alertas_invisibles,
        "escudo_antifriccion": {
            "cuotas_prepagadas_csv_cero": cuotas_prep_csv_cero,
            "contratos_prepagado_total": prep_total,
            "contratos_prepagado_parcial_sem45": prep_parcial,
            "contratos_silencio_gps_tecnico": sil_tec,
        },
        "metricas_validacion": {
            "esquema_validacion": "rolling_origin_semanal",
            "ventana_cortes_historicos": "2026-09-20 a 2026-10-11 (etiquetas 100% maduras al 2026-11-01)",
            "recall_top20_global_solo_pagos": val_summary["recall_top20_solo_pagos"],
            "recall_top20_global_pagos_y_gps": val_summary.get("recall_top20_pagos_y_gps"),
            "recall_top20_nuevos_solo_pagos": val_summary.get("recall_top20_nuevos_solo_pagos"),
            "recall_top20_nuevos_pagos_y_gps": val_summary.get("recall_top20_nuevos_pagos_y_gps"),
            "roc_auc_solo_pagos": val_summary["roc_auc_solo_pagos"],
            "roc_auc_pagos_y_gps": val_summary.get("roc_auc_pagos_y_gps"),
            "uplift_global_pp": val_summary.get("uplift_global_pp"),
            "uplift_nuevos_episodios_pp": val_summary.get("uplift_nuevos_episodios_pp"),
        },
        "distribucion_carriles": {
            "SALUD_ACTIVO": int(distribucion_carriles.get("SALUD_ACTIVO", 0)),
            "ESTRES_FLUJO": int(distribucion_carriles.get("ESTRES_FLUJO", 0)),
            "TELEMETRIA_CONTROL": int(distribucion_carriles.get("TELEMETRIA_CONTROL", 0)),
        },
        "hallazgo_bonus": hallazgo_bonus or _default_hallazgo_bonus(modo),
        "delta_cambio_regla": delta_cambio_regla,
    }
    if cuota_summary is not None:
        resumen_payload["entregable_2_cuota"] = cuota_summary
    resumen_path = _write_json(serving / "resumen_modelo.json", resumen_payload)
    return {
        "alertas_cobranza": alertas_path,
        "resumen_modelo": resumen_path,
    }
