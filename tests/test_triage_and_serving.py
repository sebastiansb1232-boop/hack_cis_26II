"""Pruebas TDD de reglas parametrizables, explicabilidad SHAP, triage y contratos JSON v1.5."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

from ml.config_loader import load_rules
from ml.run_pipeline import run_pipeline
from tests.test_pipeline import _make_synthetic_excel


def test_load_default_rules_has_required_sections() -> None:
    rules = load_rules()
    assert rules.schema_version == "1.5"
    assert 0.0 < rules.umbrales.top_riesgo_frac <= 0.5
    assert "TELEMETRIA_CONTROL" in rules.guiones_whatsapp
    assert "SALUD_ACTIVO" in rules.guiones_whatsapp
    assert "ESTRES_FLUJO" in rules.guiones_whatsapp
    assert len(rules.arquetipos) == 6
    assert len(rules.referencia_trafico_lima.bloques_hora_punta) == 2
    assert rules.umbrales.severidad_rojo_prob > rules.umbrales.severidad_naranja_prob
    assert rules.umbrales.severidad_naranja_prob >= rules.umbrales.severidad_ambar_prob


def test_baseline_pipeline_exports_full_v15_serving_bundle_with_shap_and_shield(
    tmp_path: Path,
) -> None:
    excel_path, clients = _make_synthetic_excel(tmp_path / "cuotas.xlsx", n_clients=30)
    tpl_path = tmp_path / "plantilla.csv"
    pd.DataFrame(
        {"codigo_cliente": clients, "fecha_corte": "2026-11-01", "probabilidad": np.nan}
    ).to_csv(tpl_path, index=False)

    out_csv = tmp_path / "outputs" / "pred.csv"
    serving_dir = tmp_path / "serving"

    res = run_pipeline(
        excel_path=excel_path,
        template_path=tpl_path,
        output_csv_path=out_csv,
        serving_dir=serving_dir,
    )

    alertas_path = serving_dir / "alertas_cobranza.json"
    resumen_path = serving_dir / "resumen_modelo.json"

    assert alertas_path.exists()
    assert not (serving_dir / "contratos_protegidos.json").exists()
    assert resumen_path.exists()
    assert res["n_predictions"] == 30

    alertas = json.loads(alertas_path.read_text(encoding="utf-8"))
    resumen = json.loads(resumen_path.read_text(encoding="utf-8"))

    assert alertas["schema_version"] == "1.5"
    assert resumen["schema_version"] == "1.5"

    items = alertas["items"]
    by_id = {c["id_contrato"]: c for c in items}
    assert len(items) == 30
    assert by_id["CLI10000"]["protegido"] is True
    assert by_id["CLI10000"]["motivo_proteccion"] == "PREPAGADO_TOTAL"
    assert by_id["CLI10000"]["probabilidad_atraso"] == 0.0
    assert by_id["CLI10000"]["en_top_20"] is False
    assert by_id["CLI10000"]["nivel_severidad"] == "VERDE"
    assert all(c["nivel_severidad"] in {"VERDE", "AMBAR", "NARANJA", "ROJO"} for c in items)

    # Orden descendente por probabilidad_atraso
    probs = [c["probabilidad_atraso"] for c in items]
    assert probs == sorted(probs, reverse=True)

    # Cada contrato tiene motivos_negocio (3), carril_triage, guía CRM y opciones_rescate
    first = items[0]
    assert first["carril_triage"] == "ESTRES_FLUJO"
    assert len(first["motivos_negocio"]) == 3
    assert all(isinstance(m, str) and m for m in first["motivos_negocio"])
    assert first["estado_gps"] == "SIN_SENAL"
    assert first["pulso_operativo"]["km_diarios_7d"] is None
    assert first["guia_servicios_millennium"]["requiere_verificacion_crm"] is True
    assert len(first["opciones_rescate"]) >= 1
    assert "distribucion_carriles" in resumen


def test_full_gps_pipeline_routes_three_lanes_shield_and_rescue_target(tmp_path: Path) -> None:
    from tests.test_gps_features_and_uplift import _make_synthetic_gps_data

    excel_path, clients = _make_synthetic_excel(tmp_path / "cuotas.xlsx", n_clients=30)
    tpl_path = tmp_path / "plantilla.csv"
    pd.DataFrame(
        {"codigo_cliente": clients, "fecha_corte": "2026-11-01", "probabilidad": np.nan}
    ).to_csv(tpl_path, index=False)

    tramos, eventos, ingesta_log = _make_synthetic_gps_data(n_clients=30)
    raw_dir = tmp_path / "raw"
    raw_dir.mkdir()
    tramos_path = raw_dir / "gps_tramos.parquet"
    eventos_path = raw_dir / "gps_eventos.parquet"
    log_path = raw_dir / "ingesta_log.json"
    tramos.to_parquet(tramos_path, index=False)
    eventos.to_parquet(eventos_path, index=False)
    log_path.write_text(json.dumps(ingesta_log), encoding="utf-8")

    out_csv = tmp_path / "outputs" / "pred.csv"
    serving_dir = tmp_path / "serving"

    res = run_pipeline(
        excel_path=excel_path,
        template_path=tpl_path,
        output_csv_path=out_csv,
        serving_dir=serving_dir,
        gps_tramos_path=tramos_path,
        gps_eventos_path=eventos_path,
        ingesta_log_path=log_path,
    )

    assert res["val_summary"]["modo_modelo"] == "PAGOS_Y_GPS"

    alertas = json.loads((serving_dir / "alertas_cobranza.json").read_text(encoding="utf-8"))
    resumen = json.loads((serving_dir / "resumen_modelo.json").read_text(encoding="utf-8"))

    assert resumen["modo_pipeline"] == "PAGOS_Y_GPS"
    assert resumen["metricas_validacion"]["recall_top20_global_pagos_y_gps"] is not None
    assert resumen["metricas_validacion"]["uplift_global_pp"] is not None

    by_cli = {c["id_contrato"]: c for c in alertas["items"]}

    # Escudo Anti-Fricción: PREPAGADO_TOTAL y SILENCIO_GPS_TECNICO
    assert by_cli["CLI10000"]["protegido"] is True
    assert by_cli["CLI10000"]["motivo_proteccion"] == "PREPAGADO_TOTAL"
    assert by_cli["CLI10000"]["en_top_20"] is False

    assert by_cli["CLI10007"]["protegido"] is True
    assert by_cli["CLI10007"]["motivo_proteccion"] == "SILENCIO_GPS_TECNICO"
    assert by_cli["CLI10007"]["en_top_20"] is False

    # 3 Carriles: TELEMETRIA_CONTROL > SALUD_ACTIVO > ESTRES_FLUJO
    assert by_cli["CLI10006"]["carril_triage"] == "TELEMETRIA_CONTROL"
    assert by_cli["CLI10003"]["carril_triage"] == "TELEMETRIA_CONTROL"
    assert by_cli["CLI10003"]["arquetipo_id"] == "UNIDAD_BLOQUEADA"
    assert by_cli["CLI10009"]["carril_triage"] == "SALUD_ACTIVO"
    assert by_cli["CLI10004"]["carril_triage"] == "ESTRES_FLUJO"

    # SIN_SENAL mantiene null en pulso_operativo y en km_base_puntual_diario
    assert by_cli["CLI10004"]["estado_gps"] == "SIN_SENAL"
    assert by_cli["CLI10004"]["pulso_operativo"]["km_diarios_7d"] is None
    assert by_cli["CLI10004"]["meta_rescate"]["km_base_puntual_diario"] is None

    # Unidad activa calcula línea base positiva en Meta de Rescate
    assert by_cli["CLI10002"]["estado_gps"] == "ACTIVO"
    assert by_cli["CLI10002"]["meta_rescate"]["km_base_puntual_diario"] > 0
