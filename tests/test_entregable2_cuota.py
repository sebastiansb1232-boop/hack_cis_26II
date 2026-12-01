"""Pruebas unitarias y de integración para Entregable 2 (Cuota) e ingesta incremental GPS 2–8 nov."""
from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
import pytest

from ingesta.fetch_gps import (
    NOV8_END_LIMA,
    NOV8_START_LIMA,
    _extract_eventos,
    _extract_tramos,
    load_unit_codes,
)
from ml.clean_excel import load_and_clean_excel
from ml.run_pipeline import _filter_gps_strict_cutoff, run_pipeline
from ml.train_cuota import (
    get_eligible_clients_as_of,
    get_mora_al_corte_clients,
    merge_gps_incremental,
)
from ml.validate_outputs import validate_cuota_csv

ROOT = Path(__file__).resolve().parent.parent
EXCEL_PATH = ROOT / "millennium-cuotas-y-pagos-1nov.xlsx"
TPL_CONTRATO = ROOT / "plantilla_predicciones.csv"
TPL_CUOTA = ROOT / "plantilla_predicciones_cuota.csv"


@pytest.mark.skipif(
    not (EXCEL_PATH.exists() and TPL_CUOTA.exists()),
    reason="Requiere Excel oficial y plantilla_predicciones_cuota.csv locales.",
)
def test_eligible_clients_match_official_cuota_template():
    df_clean = load_and_clean_excel(EXCEL_PATH)
    t1 = pd.read_csv(TPL_CONTRATO)
    t2 = pd.read_csv(TPL_CUOTA)

    mora = get_mora_al_corte_clients(df_clean, pd.Timestamp("2026-11-01"))
    t1_clients = set(t1["codigo_cliente"].astype(str).str.strip())
    t2_clients = set(t2["codigo_cliente"].astype(str).str.strip())

    assert len(t1_clients & mora) == 141
    assert (t1_clients - mora) == t2_clients
    assert len(t2_clients) == 351

    eligible_auto = set(get_eligible_clients_as_of(df_clean, pd.Timestamp("2026-11-01")))
    assert t2_clients.issubset(eligible_auto)


@pytest.mark.skipif(
    not (EXCEL_PATH.exists() and TPL_CUOTA.exists()),
    reason="Requiere Excel oficial y plantilla_predicciones_cuota.csv locales.",
)
def test_incremental_ingestion_loads_only_351_eligible_units():
    units = load_unit_codes(EXCEL_PATH, "raw", template_cuota_path=TPL_CUOTA)
    assert len(units) == 351
    assert len(set(units)) == 351


def test_incremental_extractors_enforce_nov2_nov8_bounds():
    hist_items = [
        {"status": "drive", "positions": [{"t": "2026-11-01 23:55:00", "s": 30}], "stats": {"distance": 5.0}},
        {"status": "drive", "positions": [{"t": "2026-11-03 10:00:00", "s": 40}], "stats": {"distance": 12.5}},
        {"status": "drive", "positions": [{"t": "2026-11-09 00:05:00", "s": 25}], "stats": {"distance": 3.0}},
    ]
    tramos = _extract_tramos("UNI_TEST", hist_items, cutoff_start=NOV8_START_LIMA, cutoff_end=NOV8_END_LIMA)
    assert len(tramos) == 1
    assert tramos[0]["fecha_lima"] == "2026-11-03"

    ev_items = [
        {"id": "e1", "time": "2026-11-02T04:50:00Z", "type": "custom", "message": "Bateria Baja"},  # 23:50 Nov 1 Lima
        {"id": "e2", "time": "2026-11-04T15:00:00Z", "type": "custom", "message": "Bateria Baja"},  # 10:00 Nov 4 Lima
        {"id": "e3", "time": "2026-11-09T06:00:00Z", "type": "custom", "message": "Bateria Baja"},  # 01:00 Nov 9 Lima
    ]
    eventos = _extract_eventos("UNI_TEST", ev_items, cutoff_start=NOV8_START_LIMA, cutoff_end=NOV8_END_LIMA)
    assert len(eventos) == 1
    assert eventos[0]["event_id"] == "e2"


def test_strict_cutoff_guard_and_incremental_merge():
    base_tramos = pd.DataFrame(
        [
            {"codigo_unidad": "U1", "fecha_lima": "2026-10-31", "timestamp_inicio_lima": "2026-10-31T10:00:00-05:00"},
            {"codigo_unidad": "U1", "fecha_lima": "2026-11-01", "timestamp_inicio_lima": "2026-11-01T10:00:00-05:00"},
        ]
    )
    nov8_tramos = pd.DataFrame(
        [
            {"codigo_unidad": "U1", "fecha_lima": "2026-11-01", "timestamp_inicio_lima": "2026-11-01T10:00:00-05:00"},
            {"codigo_unidad": "U1", "fecha_lima": "2026-11-05", "timestamp_inicio_lima": "2026-11-05T10:00:00-05:00"},
        ]
    )
    merged_t, _, _, has_nov8 = merge_gps_incremental(
        base_tramos, None, None, nov8_tramos, None, None
    )
    assert has_nov8 is True
    assert len(merged_t) == 3

    # Doble seguro para Entregable 1: jamás debe pasar filas > 2026-11-01
    e1_tramos, _ = _filter_gps_strict_cutoff(merged_t, None, cutoff_date=pd.Timestamp("2026-11-01"))
    assert len(e1_tramos) == 2
    assert set(e1_tramos["fecha_lima"]) == {"2026-10-31", "2026-11-01"}


def test_merge_gps_incremental_fallbacks_without_base_and_preserves_nov8_http_errors():
    nov8_only = pd.DataFrame(
        [{"codigo_unidad": "U1", "fecha_lima": "2026-11-05", "timestamp_inicio_lima": "2026-11-05T10:00:00-05:00"}]
    )
    # Sin Parquet base de sept-oct -> debe hacer fallback a Solo Pagos (None, None, None, False)
    mt, me, ml, has_nov8 = merge_gps_incremental(None, None, None, nov8_only, None, None)
    assert mt is None and me is None and ml is None and has_nov8 is False

    # Con base OK (200) y nov8 con fallo HTTP (500) -> debe preservar el error 500 para no fingir silencio
    base_tramos = pd.DataFrame(
        [{"codigo_unidad": "U1", "fecha_lima": "2026-10-31", "timestamp_inicio_lima": "2026-10-31T10:00:00-05:00"}]
    )
    base_log = {"unidades": {"U1": {"status_code": 200, "error": None, "n_tramos": 10, "n_eventos": 1}}}
    nov8_log = {"unidades": {"U1": {"status_code": 500, "error": "timeout", "n_tramos": 0, "n_eventos": 0}}}
    _, _, score_log, has_nov8_2 = merge_gps_incremental(
        base_tramos, None, base_log, nov8_only, None, nov8_log
    )
    assert has_nov8_2 is True
    assert score_log["unidades"]["U1"]["status_code"] == 500
    assert score_log["unidades"]["U1"]["error"] == "timeout"


@pytest.mark.skipif(
    not (EXCEL_PATH.exists() and TPL_CONTRATO.exists() and TPL_CUOTA.exists()),
    reason="Requiere archivos oficiales locales.",
)
def test_end_to_end_pipeline_generates_both_deliverables_and_enriched_serving(tmp_path: Path):
    out_eval = tmp_path / "evaluacion_predicciones.csv"
    out_contrato = tmp_path / "predicciones_contrato.csv"
    out_cuota = tmp_path / "predicciones_cuota.csv"
    serving_dir = tmp_path / "serving"

    res = run_pipeline(
        excel_path=EXCEL_PATH,
        template_path=TPL_CONTRATO,
        output_csv_path=out_eval,
        output_contrato_csv_path=out_contrato,
        serving_dir=serving_dir,
        cuota_template_path=TPL_CUOTA,
        output_cuota_csv_path=out_cuota,
    )

    assert res["n_predictions"] == 492
    assert res["n_cuota_predictions"] == 702
    assert out_contrato.exists()
    assert out_cuota.exists()

    report = validate_cuota_csv(out_cuota, TPL_CUOTA)
    assert report["ok"] is True
    assert report["csv_cuota_filas"] == 702
    assert report["contratos_elegibles"] == 351
    assert report["cuotas_prob_cero"] >= 12

    resumen = json.loads((serving_dir / "resumen_modelo.json").read_text(encoding="utf-8"))
    assert "entregable_2_cuota" in resumen
    assert resumen["entregable_2_cuota"]["total_cuotas_evaluadas"] == 702
    assert resumen["entregable_2_cuota"]["cuotas_prepagadas_forzadas_cero"] == 12

    alertas = json.loads((serving_dir / "alertas_cobranza.json").read_text(encoding="utf-8"))
    assert len(alertas["items"]) == 492
    elegibles = [it for it in alertas["items"] if it["prediccion_cuotas"]["elegible_entregable_2"]]
    no_elegibles = [it for it in alertas["items"] if not it["prediccion_cuotas"]["elegible_entregable_2"]]
    assert len(elegibles) == 351
    assert len(no_elegibles) == 141
    assert all(len(it["prediccion_cuotas"]["cuotas"]) == 2 for it in elegibles)
    assert all(len(it["prediccion_cuotas"]["cuotas"]) == 0 for it in no_elegibles)
