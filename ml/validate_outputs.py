"""Auditoría automatizada de esquemas v1.5, integridad del CSV y cumplimiento Ley N.° 29733."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

VALID_CARRILES = {"SALUD_ACTIVO", "ESTRES_FLUJO", "TELEMETRIA_CONTROL"}
VALID_ARQUETIPOS = {
    "UNIDAD_BLOQUEADA",
    "SILENCIO_GPS_RIESGO",
    "ALERTA_EVENTO_CRITICO",
    "CAIDA_SUBITA_ACTIVIDAD",
    "ESTRES_LIQUIDEZ",
    "RIESGO_INCUMPLIMIENTO",
}
VALID_PRIORIDADES = {"ALTA", "MEDIA", "BAJA"}
VALID_MOTIVOS_PROTECCION = {
    "PREPAGADO_TOTAL",
    "PREPAGADO_PARCIAL_SEM45",
    "SILENCIO_GPS_TECNICO",
}
VALID_MODOS = {"BASELINE_SOLO_PAGOS", "PAGOS_Y_GPS"}
VALID_FRANJAS = {
    "08:00-11:00",
    "11:00-14:00",
    "14:00-17:00",
    "17:00-19:00",
    "SIN_VENTANA_CONFIABLE",
}
VALID_CANALES = {"LLAMADA_PREVENTIVA", "WHATSAPP_CORTO_1_DIGITO"}
VALID_FRICCION = {"BAJA", "ALTA", None}
VALID_CONFIANZA_VENTANA = {"ALTA", "MEDIA", "BAJA", "SIN_GPS"}
VALID_DIAS_SEMANA = {
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
    "Domingo",
}
VALID_SEGMENTOS_RESILIENCIA = {"NUEVO_1_12", "CONSOLIDADO_13_52", "VETERANO_53_PLUS"}
FORBIDDEN_PII_KEYS = {"lat", "lng", "latitude", "longitude", "address"}


def _reject_non_finite(constant: str) -> Any:
    raise ValueError(f"Valor JSON no finito prohibido: {constant}")


def _load_strict_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"), parse_constant=_reject_non_finite)


def _assert_no_pii_keys(obj: Any, path: str = "") -> None:
    if isinstance(obj, dict):
        for k, v in obj.items():
            if str(k).lower() in FORBIDDEN_PII_KEYS:
                raise ValueError(f"Clave PII prohibida (Ley 29733) en {path}.{k}")
            _assert_no_pii_keys(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, item in enumerate(obj):
            _assert_no_pii_keys(item, f"{path}[{i}]")


def validate_all_outputs(
    csv_path: str | Path = ROOT_DIR / "outputs" / "evaluacion_predicciones.csv",
    template_path: str | Path = ROOT_DIR / "plantilla_predicciones.csv",
    serving_dir: str | Path = ROOT_DIR / "data" / "serving",
) -> dict[str, Any]:
    """Valida el CSV oficial (492 filas) y los 2 JSON `schema_version: 1.5`."""
    csv_p = Path(csv_path)
    tpl_p = Path(template_path)
    srv_p = Path(serving_dir)

    if not csv_p.exists():
        raise ValueError(f"No existe el CSV de predicciones: {csv_p}")
    template = pd.read_csv(tpl_p)
    pred = pd.read_csv(csv_p)

    expected_cols = ["codigo_cliente", "fecha_corte", "probabilidad"]
    if list(pred.columns) != expected_cols:
        raise ValueError(f"Columnas inválidas en CSV: {list(pred.columns)}")
    if len(pred) != len(template):
        raise ValueError(f"Conteo de filas inválido en CSV: {len(pred)} != {len(template)}")
    if pred["codigo_cliente"].tolist() != template["codigo_cliente"].tolist():
        raise ValueError("El orden de codigo_cliente en el CSV no coincide con la plantilla oficial.")
    if pred["probabilidad"].isna().any():
        raise ValueError("El CSV contiene valores NaN en probabilidad.")
    if pred["codigo_cliente"].duplicated().any():
        raise ValueError("El CSV contiene códigos de cliente duplicados.")
    if ((pred["probabilidad"] < 0.0) | (pred["probabilidad"] > 1.0)).any():
        raise ValueError("El CSV contiene probabilidades fuera de [0, 1].")

    alertas_p = srv_p / "alertas_cobranza.json"
    resumen_p = srv_p / "resumen_modelo.json"
    legacy_prot_p = srv_p / "contratos_protegidos.json"
    for p in (alertas_p, resumen_p):
        if not p.exists():
            raise ValueError(f"Falta artefacto JSON obligatorio: {p}")
    if legacy_prot_p.exists():
        raise ValueError(
            "contratos_protegidos.json es obsoleto en schema_version 1.5; debe unificarse en alertas_cobranza.json."
        )

    alertas_doc = _load_strict_json(alertas_p)
    resumen_doc = _load_strict_json(resumen_p)
    _assert_no_pii_keys(alertas_doc, "alertas_cobranza")
    _assert_no_pii_keys(resumen_doc, "resumen_modelo")

    for name, doc in (
        ("alertas_cobranza.json", alertas_doc),
        ("resumen_modelo.json", resumen_doc),
    ):
        if doc.get("schema_version") != "1.5":
            raise ValueError(f"{name} no cumple schema_version == '1.5'.")

    if resumen_doc.get("modo_pipeline") not in VALID_MODOS:
        raise ValueError(f"modo_pipeline inválido: {resumen_doc.get('modo_pipeline')}")

    m_val = resumen_doc.get("metricas_validacion", {})
    rec_base = m_val.get("recall_top20_global_solo_pagos")
    if rec_base is None or not (0.0 <= float(rec_base) <= 1.0):
        raise ValueError("recall_top20_global_solo_pagos inválido en resumen_modelo.json.")
    rec_new = m_val.get("recall_top20_nuevos_solo_pagos")
    if rec_new is not None and not (0.0 <= float(rec_new) <= 1.0):
        raise ValueError("recall_top20_nuevos_solo_pagos fuera de [0, 1].")

    items = alertas_doc.get("items", [])
    if len(items) != len(template):
        raise ValueError(
            f"alertas_cobranza.json debe contener todos los contratos ({len(items)} != {len(template)})."
        )

    probs = [float(a["probabilidad_atraso"]) for a in items]
    if probs != sorted(probs, reverse=True):
        raise ValueError("alertas_cobranza.json no está ordenado descendentemente por probabilidad.")

    csv_prob_by_cli = dict(
        zip(pred["codigo_cliente"].astype(str), pred["probabilidad"].astype(float))
    )
    seen_clients: set[str] = set()
    for a in items:
        cli = a["id_contrato"]
        if cli in seen_clients:
            raise ValueError(f"Contrato duplicado en alertas_cobranza.json: {cli}")
        seen_clients.add(cli)

        if a.get("carril_triage") not in VALID_CARRILES:
            raise ValueError(f"carril_triage inválido para {cli}: {a.get('carril_triage')}")
        if a.get("arquetipo_id") not in VALID_ARQUETIPOS:
            raise ValueError(f"arquetipo_id inválido para {cli}: {a.get('arquetipo_id')}")
        if a.get("prioridad") not in VALID_PRIORIDADES:
            raise ValueError(f"prioridad inválida para {cli}: {a.get('prioridad')}")
        if not (0.0 <= float(a["probabilidad_atraso"]) <= 1.0):
            raise ValueError(f"Probabilidad fuera de [0, 1] para {cli}")

        if a.get("bloqueo_activo") is True and a.get("carril_triage") != "TELEMETRIA_CONTROL":
            raise ValueError(f"Contrato bloqueado {cli} debe enrutarse a TELEMETRIA_CONTROL.")

        motivo = a.get("motivo_proteccion")
        if a.get("protegido"):
            if motivo not in VALID_MOTIVOS_PROTECCION:
                raise ValueError(f"motivo_proteccion inválido para {cli}: {motivo}")
            if motivo == "PREPAGADO_TOTAL":
                if float(a["probabilidad_atraso"]) != 0.0 or a.get("en_top_20"):
                    raise ValueError(
                        f"PREPAGADO_TOTAL {cli} debe tener probabilidad 0.0 y en_top_20=False."
                    )
                if csv_prob_by_cli.get(cli) != 0.0:
                    raise ValueError(
                        f"PREPAGADO_TOTAL {cli} debe tener probabilidad 0.0 también en el CSV oficial."
                    )
            if motivo == "SILENCIO_GPS_TECNICO" and a.get("en_top_20"):
                raise ValueError(f"SILENCIO_GPS_TECNICO {cli} debe tener en_top_20=False.")
        elif motivo is not None:
            raise ValueError(f"Contrato no protegido {cli} no debe tener motivo_proteccion.")

        if a.get("estado_gps") == "SIN_SENAL":
            pulso = a.get("pulso_operativo", {})
            non_null = {
                k: v for k, v in pulso.items() if k != "eventos_salud_7d" and v is not None
            }
            if non_null:
                raise ValueError(
                    f"Contrato SIN_SENAL {cli} tiene métricas GPS imputadas (no null): {non_null}"
                )

        if not a.get("motivos_negocio"):
            raise ValueError(f"Faltan motivos_negocio para {cli}")

        co = a.get("contacto_optimo")
        if not isinstance(co, dict):
            raise ValueError(f"Falta bloque contacto_optimo para {cli}")
        if co.get("franja_horaria") not in VALID_FRANJAS:
            raise ValueError(f"franja_horaria inválida para {cli}: {co.get('franja_horaria')}")
        if co.get("canal_sugerido") not in VALID_CANALES:
            raise ValueError(f"canal_sugerido inválido para {cli}: {co.get('canal_sugerido')}")
        if co.get("nivel_friccion_vial") not in VALID_FRICCION:
            raise ValueError(
                f"nivel_friccion_vial inválido para {cli}: {co.get('nivel_friccion_vial')}"
            )
        if co.get("franja_horaria") == "SIN_VENTANA_CONFIABLE":
            if co.get("pct_tiempo_en_movimiento_franja") is not None:
                raise ValueError(
                    f"Contrato SIN_VENTANA_CONFIABLE {cli} debe tener pct_tiempo_en_movimiento_franja=null."
                )
            if co.get("nivel_friccion_vial") is not None:
                raise ValueError(
                    f"Contrato SIN_VENTANA_CONFIABLE {cli} debe tener nivel_friccion_vial=null."
                )
            if co.get("canal_sugerido") != "WHATSAPP_CORTO_1_DIGITO":
                raise ValueError(
                    f"Contrato SIN_VENTANA_CONFIABLE {cli} debe usar canal WHATSAPP_CORTO_1_DIGITO."
                )
        else:
            if co.get("pct_tiempo_en_movimiento_franja") is None:
                raise ValueError(
                    f"Contrato con ventana confiable {cli} debe tener pct_tiempo_en_movimiento_franja no nulo."
                )
        if co.get("confianza_ventana") not in VALID_CONFIANZA_VENTANA:
            raise ValueError(
                f"confianza_ventana inválida para {cli}: {co.get('confianza_ventana')}"
            )
        if co.get("dia_habitual_pago") not in VALID_DIAS_SEMANA:
            raise ValueError(
                f"dia_habitual_pago inválido para {cli}: {co.get('dia_habitual_pago')}"
            )

        res_blk = a.get("resiliencia")
        if not isinstance(res_blk, dict):
            raise ValueError(f"Falta bloque resiliencia para {cli}")
        if res_blk.get("segmento_antiguedad") not in VALID_SEGMENTOS_RESILIENCIA:
            raise ValueError(
                f"segmento_antiguedad inválido para {cli}: {res_blk.get('segmento_antiguedad')}"
            )
        if not isinstance(res_blk.get("cuotas_pagadas"), int) or res_blk["cuotas_pagadas"] < 0:
            raise ValueError(f"cuotas_pagadas inválido en resiliencia para {cli}")
        if (
            not isinstance(res_blk.get("acuerdos_completados"), int)
            or res_blk["acuerdos_completados"] < 0
        ):
            raise ValueError(f"acuerdos_completados inválido en resiliencia para {cli}")
        if not res_blk.get("oferta_sugerida"):
            raise ValueError(f"Falta oferta_sugerida en resiliencia para {cli}")

        guia = a.get("guia_servicios_millennium")
        if not isinstance(guia, dict) or guia.get("requiere_verificacion_crm") is not True:
            raise ValueError(f"guia_servicios_millennium inválida para {cli}")

    return {
        "ok": True,
        "schema_version": "1.5",
        "n_csv_rows": int(len(pred)),
        "n_items": len(items),
        "n_top20": sum(1 for a in items if a.get("en_top_20")),
        "n_protegidos": sum(1 for a in items if a.get("protegido")),
        "modo_pipeline": resumen_doc["modo_pipeline"],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Auditoría de artefactos de salida — Rol 2 (v1.5)")
    parser.add_argument("--csv", default=str(ROOT_DIR / "outputs" / "evaluacion_predicciones.csv"))
    parser.add_argument("--template", default=str(ROOT_DIR / "plantilla_predicciones.csv"))
    parser.add_argument("--serving-dir", default=str(ROOT_DIR / "data" / "serving"))
    args = parser.parse_args()

    report = validate_all_outputs(
        csv_path=args.csv,
        template_path=args.template,
        serving_dir=args.serving_dir,
    )
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
