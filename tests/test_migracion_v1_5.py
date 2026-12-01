"""Pruebas TDD de migración de Rol 2 al contrato schema_version 1.5 (spec v1.7)."""
from __future__ import annotations

import pandas as pd

from ml.features_gps import build_gps_features


def test_gps_features_calcula_friccion_vial_y_eventos_salud_7d() -> None:
    """Costura GPS: calcula velocidad promedio drive y eventos de fricción por bloque, más Crash Detection 7d."""
    cutoff = pd.Timestamp("2026-11-01")
    tramos_rows = []
    # Unidad U_CONG: 6 días con tráfico lento (10 km/h) en 08:00-11:00 y estacionada en 14:00-17:00
    for day in range(20, 26):
        tramos_rows.append(
            {
                "codigo_unidad": "U_CONG",
                "timestamp_inicio_lima": f"2026-10-{day:02d} 09:00:00",
                "status_tramo": "drive",
                "distancia_km": 15.0,
                "duracion_mov_seg": 5400.0,
                "duracion_detenido_seg": 600.0,
                "velocidad_prom_kmh": 10.0,
                "bateria_ext_min_v": 12.6,
                "potencia_senal_prom_pct": 95.0,
                "bloqueo_activo": False,
            }
        )
        tramos_rows.append(
            {
                "codigo_unidad": "U_CONG",
                "timestamp_inicio_lima": f"2026-10-{day:02d} 15:00:00",
                "status_tramo": "stop",
                "distancia_km": 0.0,
                "duracion_mov_seg": 0.0,
                "duracion_detenido_seg": 3600.0,
                "velocidad_prom_kmh": 0.0,
                "bateria_ext_min_v": 12.5,
                "potencia_senal_prom_pct": 95.0,
                "bloqueo_activo": False,
            }
        )

    # Eventos en esquema v1.7 (`type` + `message_norm`)
    eventos_df = pd.DataFrame(
        [
            {
                "codigo_unidad": "U_CONG",
                "timestamp_lima": "2026-10-28 09:30:00",
                "type": "custom",
                "message_norm": "Frenado brusco",
                "duration_seconds": 0.0,
            },
            {
                "codigo_unidad": "U_CONG",
                "timestamp_lima": "2026-10-29 18:10:00",
                "type": "idle_duration",
                "message_norm": "idle_duration",
                "duration_seconds": 900.0,
            },
            {
                "codigo_unidad": "U_CONG",
                "timestamp_lima": "2026-10-30 10:00:00",
                "type": "custom",
                "message_norm": "Crash Detection",
                "duration_seconds": 0.0,
            },
            {
                "codigo_unidad": "U_CONG",
                "timestamp_lima": "2026-10-31 11:00:00",
                "type": "stop_duration",
                "message_norm": "stop_duration",
                "duration_seconds": 50.0 * 3600.0,
            },
        ]
    )

    feats = build_gps_features(
        tramos_df=pd.DataFrame(tramos_rows),
        eventos_df=eventos_df,
        ingesta_log=None,
        cutoff_date=cutoff,
        unit_codes=["U_CONG"],
    )
    row = feats.iloc[0]
    assert row["vel_prom_drive_bloque_08_11"] == 10.0
    assert pd.isna(row["vel_prom_drive_bloque_14_17"])
    assert row["eventos_friccion_bloque_08_11"] == 1
    assert row["eventos_friccion_bloque_17_19"] == 1
    assert row["eventos_friccion_bloque_14_17"] == 0
    assert row["conteo_crash_7d"] == 1
    assert "Crash Detection" in row["eventos_salud_7d_lista"]
    assert "stop_duration (>48h)" in row["eventos_salud_7d_lista"]


def test_rolling_origin_reporta_recall_nuevos_episodios() -> None:
    """Costura validación temporal: reporta Recall@20% Global y Recall@20% Nuevos Episodios."""
    from pathlib import Path

    from ml.clean_excel import load_and_clean_excel
    from ml.train_validate import run_rolling_origin_baseline

    root = Path(__file__).resolve().parent.parent
    excel_path = root / "millennium-cuotas-y-pagos-1nov.xlsx"
    df_clean = load_and_clean_excel(excel_path)
    _, summary = run_rolling_origin_baseline(df_clean)

    assert "recall_top20_nuevos_solo_pagos" in summary
    rec_nuevos = summary["recall_top20_nuevos_solo_pagos"]
    assert rec_nuevos is not None
    assert 0.0 <= rec_nuevos <= 1.0
    assert len(summary["folds"]) == 3
    for fold in summary["folds"]:
        assert "recall_top20_nuevos" in fold
        assert "nuevos_episodios_val" in fold
        assert fold["nuevos_episodios_val"] > 0


def test_triage_v1_5_arquetipos_escudo_friccion_y_resiliencia() -> None:
    """Costura Triage: 6 arquetipos, Escudo unificado, Fricción Vial híbrida, Resiliencia y Guía CRM."""
    import numpy as np

    from ml.config_loader import load_rules
    from ml.explain_and_triage import build_triage_and_explanations
    from ml.train_validate import make_lgbm_model

    rules = load_rules()
    feature_cols = ["atraso_ultima_cuota_dias", "antiguedad_cuota", "pagos_parciales_ultima_cuota"]
    rng = np.random.default_rng(7)
    X_train = pd.DataFrame(
        {
            "atraso_ultima_cuota_dias": rng.uniform(0, 15, size=60),
            "antiguedad_cuota": rng.integers(1, 70, size=60),
            "pagos_parciales_ultima_cuota": rng.integers(1, 4, size=60),
        }
    )
    y_train = (X_train["atraso_ultima_cuota_dias"] > 7).astype(int)
    model = make_lgbm_model()
    model.fit(X_train, y_train)

    base = {
        "atraso_ultima_cuota_dias": 0.0,
        "antiguedad_cuota": 55.0,
        "pagos_parciales_ultima_cuota": 1.0,
        "cuotas_fraccionadas_30d": 0,
        "flag_fraccionada_en_curso": 0,
        "racha_puntual_semanas": 4,
        "cuotas_impagas_abiertas": 0,
        "cuotas_pagadas": 54,
        "acuerdos_completados": 2,
        "dia_habitual_pago": "Miércoles",
        "cuotas_futuras_prepagadas": 0,
        "flag_todas_prepagadas": 0,
        "estado_gps": "ACTIVO",
        "km_diarios_7d": 120.0,
        "km_diarios_base_30d": 140.0,
        "variacion_km_pct": -14.3,
        "horas_activas_7d": 35.0,
        "dias_trabajados_7d": 6.0,
        "max_parada_horas_7d": 10.0,
        "bateria_ext_min_7d": 12.6,
        "dias_sin_senal_7d": 0.0,
        "max_offline_horas_14d": 1.0,
        "conteo_manipulacion_14d": 0,
        "conteo_falla_tecnica_gps_14d": 0,
        "conteo_eventos_salud_14d": 0,
        "conteo_crash_7d": 0,
        "eventos_salud_7d_lista": [],
        "flag_bloqueo_activo_7d": 0,
        "pct_mov_bloque_08_11": np.nan,
        "dias_cov_bloque_08_11": 0,
        "vel_prom_drive_bloque_08_11": np.nan,
        "eventos_friccion_bloque_08_11": 0,
        "pct_mov_bloque_11_14": np.nan,
        "dias_cov_bloque_11_14": 0,
        "vel_prom_drive_bloque_11_14": np.nan,
        "eventos_friccion_bloque_11_14": 0,
        "pct_mov_bloque_14_17": np.nan,
        "dias_cov_bloque_14_17": 0,
        "vel_prom_drive_bloque_14_17": np.nan,
        "eventos_friccion_bloque_14_17": 0,
        "pct_mov_bloque_17_19": np.nan,
        "dias_cov_bloque_17_19": 0,
        "vel_prom_drive_bloque_17_19": np.nan,
        "eventos_friccion_bloque_17_19": 0,
    }

    rows = [
        # 1. UNIDAD_BLOQUEADA -> TELEMETRIA_CONTROL (nunca SALUD_ACTIVO)
        {
            **base,
            "codigo_cliente": "CLI_BLOQ",
            "codigo_unidad": "U_BLOQ",
            "probabilidad": 0.85,
            "flag_bloqueo_activo_7d": 1,
            "variacion_km_pct": -70.0,
        },
        # 2. ALERTA_EVENTO_CRITICO (Crash Detection) + nocturno estacionado en hora punta 08-11
        {
            **base,
            "codigo_cliente": "CLI_CRASH",
            "codigo_unidad": "U_CRASH",
            "probabilidad": 0.80,
            "conteo_crash_7d": 1,
            "conteo_eventos_salud_14d": 1,
            "eventos_salud_7d_lista": ["Crash Detection"],
            "pct_mov_bloque_08_11": 5.0,
            "dias_cov_bloque_08_11": 6,
            "vel_prom_drive_bloque_08_11": 28.0,
            "eventos_friccion_bloque_08_11": 0,
        },
        # 3. VETERANO + CAIDA_SUBITA_ACTIVIDAD + congestión GPS (vel 11 km/h) -> WHATSAPP
        {
            **base,
            "codigo_cliente": "CLI_CAIDA",
            "codigo_unidad": "U_CAIDA",
            "probabilidad": 0.78,
            "variacion_km_pct": -55.0,
            "max_parada_horas_7d": 52.0,
            "eventos_salud_7d_lista": ["stop_duration (>48h)"],
            "pct_mov_bloque_14_17": 12.0,
            "dias_cov_bloque_14_17": 6,
            "vel_prom_drive_bloque_14_17": 11.0,
            "eventos_friccion_bloque_14_17": 2,
        },
        # 4. VETERANO + RIESGO_INCUMPLIMIENTO -> oferta Devolución Voluntaria / plan supervisor
        {
            **base,
            "codigo_cliente": "CLI_INCUMP",
            "codigo_unidad": "U_INCUMP",
            "probabilidad": 0.90,
            "atraso_ultima_cuota_dias": 12.0,
            "cuotas_impagas_abiertas": 2,
        },
        # 5. PREPAGADO_TOTAL -> protegido=True, en_top_20=False, prob=0.0
        {
            **base,
            "codigo_cliente": "CLI_PREP_TOT",
            "codigo_unidad": "U_PT",
            "probabilidad": 0.0,
            "cuotas_futuras_prepagadas": 2,
            "flag_todas_prepagadas": 1,
        },
        # 6. SILENCIO_GPS_TECNICO -> protegido=True, en_top_20=False, SIN_VENTANA_CONFIABLE
        {
            **base,
            "codigo_cliente": "CLI_SIL_TEC",
            "codigo_unidad": "U_ST",
            "probabilidad": 0.95,
            "max_offline_horas_14d": 36.0,
            "pct_mov_bloque_14_17": 5.0,
            "dias_cov_bloque_14_17": 6,
        },
        # 7. PREPAGADO_PARCIAL_SEM45 -> protegido=True, pero evaluado en en_top_20=True por prob alta
        {
            **base,
            "codigo_cliente": "CLI_PREP_PAR",
            "codigo_unidad": "U_PP",
            "probabilidad": 0.99,
            "cuotas_futuras_prepagadas": 1,
            "flag_todas_prepagadas": 0,
            "pagos_parciales_ultima_cuota": 2.0,
        },
    ]

    items, distribucion_carriles = build_triage_and_explanations(
        score_df=pd.DataFrame(rows),
        model=model,
        feature_cols=feature_cols,
        rules=rules,
    )
    by_id = {item["id_contrato"]: item for item in items}

    assert len(items) == 7
    # 1. Bloqueo -> TELEMETRIA_CONTROL
    assert by_id["CLI_BLOQ"]["carril_triage"] == "TELEMETRIA_CONTROL"
    assert by_id["CLI_BLOQ"]["arquetipo_id"] == "UNIDAD_BLOQUEADA"
    assert by_id["CLI_BLOQ"]["bloqueo_activo"] is True
    assert "TELEMETRIA_CONTROL" in distribucion_carriles

    # 2. Crash -> SALUD_ACTIVO + nocturno estacionado en 08-11 mantiene BAJA + LLAMADA
    assert by_id["CLI_CRASH"]["carril_triage"] == "SALUD_ACTIVO"
    assert by_id["CLI_CRASH"]["arquetipo_id"] == "ALERTA_EVENTO_CRITICO"
    assert by_id["CLI_CRASH"]["contacto_optimo"]["franja_horaria"] == "08:00-11:00"
    assert by_id["CLI_CRASH"]["contacto_optimo"]["nivel_friccion_vial"] == "BAJA"
    assert by_id["CLI_CRASH"]["contacto_optimo"]["canal_sugerido"] == "LLAMADA_PREVENTIVA"

    # 3. Congestión GPS -> ALTA + WHATSAPP + Resiliencia veterano en caída súbita
    assert by_id["CLI_CAIDA"]["arquetipo_id"] == "CAIDA_SUBITA_ACTIVIDAD"
    assert by_id["CLI_CAIDA"]["contacto_optimo"]["nivel_friccion_vial"] == "ALTA"
    assert by_id["CLI_CAIDA"]["contacto_optimo"]["canal_sugerido"] == "WHATSAPP_CORTO_1_DIGITO"
    assert "exprés" in by_id["CLI_CAIDA"]["resiliencia"]["oferta_sugerida"].lower()

    # 4. Veterano en RIESGO_INCUMPLIMIENTO -> oferta distinta (Devolución Voluntaria)
    assert by_id["CLI_INCUMP"]["arquetipo_id"] == "RIESGO_INCUMPLIMIENTO"
    assert "devolución voluntaria" in by_id["CLI_INCUMP"]["resiliencia"]["oferta_sugerida"].lower()
    assert by_id["CLI_INCUMP"]["guia_servicios_millennium"]["requiere_verificacion_crm"] is True
    assert len(by_id["CLI_INCUMP"]["guia_servicios_millennium"]["servicios_a_verificar_en_crm"]) >= 1
    assert len(by_id["CLI_INCUMP"]["motivos_negocio"]) == 3
    assert isinstance(by_id["CLI_INCUMP"]["motivos_negocio"][0], str)
    assert len(by_id["CLI_INCUMP"]["opciones_rescate"]) >= 1

    # 5, 6, 7. Escudo Anti-Fricción unificado
    assert by_id["CLI_PREP_TOT"]["protegido"] is True
    assert by_id["CLI_PREP_TOT"]["motivo_proteccion"] == "PREPAGADO_TOTAL"
    assert by_id["CLI_PREP_TOT"]["en_top_20"] is False

    assert by_id["CLI_SIL_TEC"]["protegido"] is True
    assert by_id["CLI_SIL_TEC"]["motivo_proteccion"] == "SILENCIO_GPS_TECNICO"
    assert by_id["CLI_SIL_TEC"]["en_top_20"] is False
    assert by_id["CLI_SIL_TEC"]["contacto_optimo"]["franja_horaria"] == "SIN_VENTANA_CONFIABLE"

    assert by_id["CLI_PREP_PAR"]["protegido"] is True
    assert by_id["CLI_PREP_PAR"]["motivo_proteccion"] == "PREPAGADO_PARCIAL_SEM45"
    assert by_id["CLI_PREP_PAR"]["en_top_20"] is True
    assert by_id["CLI_PREP_PAR"]["arquetipo_id"] == "ESTRES_LIQUIDEZ"


def test_pipeline_y_validador_v1_5_unificado(tmp_path) -> None:
    """Costura Pipeline + Validador QA: exporta 2 JSON v1.5 unificados y CSV de 492 filas."""
    import json
    from pathlib import Path

    from ml.run_pipeline import run_pipeline
    from ml.validate_outputs import validate_all_outputs

    root = Path(__file__).resolve().parent.parent
    excel_path = root / "millennium-cuotas-y-pagos-1nov.xlsx"
    template_path = root / "plantilla_predicciones.csv"
    out_csv = tmp_path / "evaluacion_predicciones.csv"
    serving_dir = tmp_path / "serving"

    res = run_pipeline(
        excel_path=excel_path,
        template_path=template_path,
        output_csv_path=out_csv,
        serving_dir=serving_dir,
    )
    assert res["n_predictions"] == 492
    assert (serving_dir / "alertas_cobranza.json").exists()
    assert (serving_dir / "resumen_modelo.json").exists()
    assert not (serving_dir / "contratos_protegidos.json").exists()

    alertas_doc = json.loads((serving_dir / "alertas_cobranza.json").read_text(encoding="utf-8"))
    resumen_doc = json.loads((serving_dir / "resumen_modelo.json").read_text(encoding="utf-8"))

    assert alertas_doc["schema_version"] == "1.5"
    assert len(alertas_doc["items"]) == 492
    assert resumen_doc["schema_version"] == "1.5"
    assert resumen_doc["total_contratos_evaluados"] == 492
    assert resumen_doc["escudo_antifriccion"]["contratos_prepagado_total"] == 2
    assert resumen_doc["escudo_antifriccion"]["contratos_prepagado_parcial_sem45"] == 10
    assert resumen_doc["metricas_validacion"]["recall_top20_nuevos_solo_pagos"] is not None

    report = validate_all_outputs(
        csv_path=out_csv,
        template_path=template_path,
        serving_dir=serving_dir,
    )
    assert report["ok"] is True


def test_review_fixes_friccion_offpeak_parada_configurable_y_validacion_cruzada(
    tmp_path,
) -> None:
    """Verifica correcciones del code-review: off-peak fluido=BAJA, parada_larga configurable y cruce CSV."""
    import json
    from pathlib import Path
    import numpy as np
    import pytest

    from ml.config_loader import load_rules
    from ml.explain_and_triage import build_triage_and_explanations
    from ml.train_validate import make_lgbm_model
    from ml.validate_outputs import validate_all_outputs

    # 1. parada_larga_horas configurable en features_gps (24h en vez de 48h hardcodeado)
    cutoff = pd.Timestamp("2026-11-01")
    ev_df = pd.DataFrame(
        [
            {
                "codigo_unidad": "U_STOP",
                "timestamp_lima": "2026-10-30 10:00:00",
                "type": "stop_duration",
                "message_norm": "stop_duration",
                "duration_seconds": 30.0 * 3600.0,
            }
        ]
    )
    feats_24 = build_gps_features(
        tramos_df=None,
        eventos_df=ev_df,
        ingesta_log=None,
        cutoff_date=cutoff,
        unit_codes=["U_STOP"],
        parada_larga_horas=24.0,
    )
    assert "stop_duration (>24h)" in feats_24.iloc[0]["eventos_salud_7d_lista"]

    # 2. Off-peak fluido (14:00-17:00, vel 32 km/h, 0 eventos, pct_mov=35%) -> friccion BAJA + WHATSAPP
    rules = load_rules()
    feature_cols = ["atraso_ultima_cuota_dias"]
    X_tr = pd.DataFrame({"atraso_ultima_cuota_dias": np.linspace(0, 14, 40)})
    y_tr = (X_tr["atraso_ultima_cuota_dias"] >= 7).astype(int)
    model = make_lgbm_model()
    model.fit(X_tr, y_tr)

    row_offpeak = {
        "codigo_cliente": "CLI_OFF",
        "codigo_unidad": "U_OFF",
        "probabilidad": 0.6,
        "atraso_ultima_cuota_dias": 2.0,
        "antiguedad_cuota": 20.0,
        "pagos_parciales_ultima_cuota": 1.0,
        "cuotas_fraccionadas_30d": 0,
        "flag_fraccionada_en_curso": 0,
        "racha_puntual_semanas": 2,
        "cuotas_impagas_abiertas": 0,
        "cuotas_pagadas": 19,
        "acuerdos_completados": 0,
        "dia_habitual_pago": "Jueves",
        "cuotas_futuras_prepagadas": 0,
        "flag_todas_prepagadas": 0,
        "estado_gps": "ACTIVO",
        "km_diarios_7d": 120.0,
        "km_diarios_base_30d": 125.0,
        "variacion_km_pct": -4.0,
        "horas_activas_7d": 30.0,
        "dias_trabajados_7d": 6.0,
        "max_parada_horas_7d": 8.0,
        "bateria_ext_min_7d": 12.6,
        "dias_sin_senal_7d": 0.0,
        "max_offline_horas_14d": 1.0,
        "conteo_manipulacion_14d": 0,
        "conteo_falla_tecnica_gps_14d": 0,
        "conteo_eventos_salud_14d": 0,
        "conteo_crash_7d": 0,
        "eventos_salud_7d_lista": [],
        "flag_bloqueo_activo_7d": 0,
        "pct_mov_bloque_14_17": 35.0,
        "dias_cov_bloque_14_17": 6,
        "vel_prom_drive_bloque_14_17": 32.0,
        "eventos_friccion_bloque_14_17": 0,
    }
    items, _ = build_triage_and_explanations(
        score_df=pd.DataFrame([row_offpeak]),
        model=model,
        feature_cols=feature_cols,
        rules=rules,
    )
    co = items[0]["contacto_optimo"]
    assert co["franja_horaria"] == "14:00-17:00"
    assert co["nivel_friccion_vial"] == "BAJA"
    assert co["canal_sugerido"] == "WHATSAPP_CORTO_1_DIGITO"

    # 3. Validador QA rechaza CSV desordenado o PREPAGADO_TOTAL != 0.0 en CSV
    root = Path(__file__).resolve().parent.parent
    tpl = pd.read_csv(root / "plantilla_predicciones.csv")
    pred_ok = pd.read_csv(root / "outputs" / "evaluacion_predicciones.csv")
    bad_csv = tmp_path / "bad_order.csv"
    pred_ok.iloc[::-1].to_csv(bad_csv, index=False)
    with pytest.raises(ValueError, match="orden"):
        validate_all_outputs(
            csv_path=bad_csv,
            template_path=root / "plantilla_predicciones.csv",
            serving_dir=root / "data" / "serving",
        )

    # 4. Validador QA rechaza SIN_VENTANA_CONFIABLE con canal LLAMADA_PREVENTIVA
    srv = tmp_path / "srv"
    srv.mkdir()
    alertas_doc = json.loads((root / "data" / "serving" / "alertas_cobranza.json").read_text(encoding="utf-8"))
    resumen_doc = json.loads((root / "data" / "serving" / "resumen_modelo.json").read_text(encoding="utf-8"))
    alertas_doc["items"][0]["contacto_optimo"]["canal_sugerido"] = "LLAMADA_PREVENTIVA"
    (srv / "alertas_cobranza.json").write_text(json.dumps(alertas_doc), encoding="utf-8")
    (srv / "resumen_modelo.json").write_text(json.dumps(resumen_doc), encoding="utf-8")
    with pytest.raises(ValueError, match="WHATSAPP_CORTO_1_DIGITO"):
        validate_all_outputs(
            csv_path=root / "outputs" / "evaluacion_predicciones.csv",
            template_path=root / "plantilla_predicciones.csv",
            serving_dir=srv,
        )



