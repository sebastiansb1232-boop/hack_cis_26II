"""Orquestador único del pipeline Data & ML (Entregable 1 Contrato <= 1 nov + Entregable 2 Cuota <= 8 nov)."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
import time
from typing import Any

import pandas as pd

# Permite ejecutar tanto `python ml/run_pipeline.py` como `python -m ml.run_pipeline`
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ml.clean_excel import load_and_clean_excel
from ml.config_loader import DEFAULT_RULES_PATH, load_rules
from ml.explain_and_triage import build_triage_and_explanations
from ml.export_artifacts import (
    attach_cuota_predictions_to_items,
    export_predictions_csv,
    export_serving_bundle,
)
from ml.train_cuota import (
    export_cuota_predictions_csv,
    merge_gps_incremental,
    train_and_score_cuota_pipeline,
)
from ml.train_validate import FINAL_CUTOFF, train_and_score_full_pipeline
from ml.validate_outputs import validate_all_outputs

DEFAULT_EXCEL_PATH = (
    ROOT_DIR / "data" / "raw" / "millennium-cuotas-y-pagos-1nov.xlsx"
    if (ROOT_DIR / "data" / "raw" / "millennium-cuotas-y-pagos-1nov.xlsx").exists()
    else ROOT_DIR / "millennium-cuotas-y-pagos-1nov.xlsx"
)
DEFAULT_GPS_TRAMOS_PATH = ROOT_DIR / "data" / "raw" / "gps_tramos.parquet"
DEFAULT_GPS_EVENTOS_PATH = ROOT_DIR / "data" / "raw" / "gps_eventos.parquet"
DEFAULT_INGESTA_LOG_PATH = ROOT_DIR / "data" / "raw" / "ingesta_log.json"

DEFAULT_GPS_TRAMOS_NOV8_PATH = ROOT_DIR / "data" / "raw" / "gps_tramos_nov8.parquet"
DEFAULT_GPS_EVENTOS_NOV8_PATH = ROOT_DIR / "data" / "raw" / "gps_eventos_nov8.parquet"
DEFAULT_INGESTA_LOG_NOV8_PATH = ROOT_DIR / "data" / "raw" / "ingesta_log_nov8.json"

DEFAULT_CUOTA_TEMPLATE_PATH = ROOT_DIR / "plantilla_predicciones_cuota.csv"
DEFAULT_CUOTA_OUTPUT_CSV_PATH = ROOT_DIR / "outputs" / "predicciones_cuota.csv"
DEFAULT_CONTRATO_OUTPUT_CSV_PATH = ROOT_DIR / "outputs" / "predicciones_contrato.csv"


def _load_optional_gps_inputs(
    gps_tramos_path: str | Path | None,
    gps_eventos_path: str | Path | None,
    ingesta_log_path: str | Path | None,
) -> tuple[pd.DataFrame | None, pd.DataFrame | None, dict[str, Any] | None]:
    """Carga artefactos de telemetría GPS si existen en disco."""
    tramos_df: pd.DataFrame | None = None
    eventos_df: pd.DataFrame | None = None
    ingesta_log: dict[str, Any] | None = None

    if gps_tramos_path is not None and Path(gps_tramos_path).exists():
        tramos_df = pd.read_parquet(gps_tramos_path)
    if gps_eventos_path is not None and Path(gps_eventos_path).exists():
        eventos_df = pd.read_parquet(gps_eventos_path)
    if ingesta_log_path is not None and Path(ingesta_log_path).exists():
        ingesta_log = json.loads(Path(ingesta_log_path).read_text(encoding="utf-8"))
    return tramos_df, eventos_df, ingesta_log


def _filter_gps_strict_cutoff(
    tramos_df: pd.DataFrame | None,
    eventos_df: pd.DataFrame | None,
    cutoff_date: pd.Timestamp = FINAL_CUTOFF,
) -> tuple[pd.DataFrame | None, pd.DataFrame | None]:
    """Doble seguro anti-fuga: garantiza que Entregable 1 jamás vea telemetría posterior a `cutoff_date`."""
    cutoff = pd.Timestamp(cutoff_date).normalize()
    cutoff_end = cutoff + pd.Timedelta(days=1) - pd.Timedelta(seconds=1)

    filtered_tramos = tramos_df
    if tramos_df is not None and not tramos_df.empty:
        if "fecha_lima" in tramos_df.columns:
            fechas = pd.to_datetime(tramos_df["fecha_lima"], errors="coerce")
            filtered_tramos = tramos_df[fechas <= cutoff].copy()
        elif "timestamp_inicio_lima" in tramos_df.columns:
            ts = pd.to_datetime(tramos_df["timestamp_inicio_lima"], errors="coerce")
            ts_naive = ts.dt.tz_localize(None) if getattr(ts.dt, "tz", None) is not None else ts
            filtered_tramos = tramos_df[ts_naive <= cutoff_end].copy()

    filtered_eventos = eventos_df
    if eventos_df is not None and not eventos_df.empty and "timestamp_lima" in eventos_df.columns:
        ts_ev = pd.to_datetime(eventos_df["timestamp_lima"], errors="coerce")
        ts_ev_naive = ts_ev.dt.tz_localize(None) if getattr(ts_ev.dt, "tz", None) is not None else ts_ev
        filtered_eventos = eventos_df[ts_ev_naive <= cutoff_end].copy()

    return filtered_tramos, filtered_eventos


def run_pipeline(
    excel_path: str | Path = DEFAULT_EXCEL_PATH,
    template_path: str | Path = ROOT_DIR / "plantilla_predicciones.csv",
    output_csv_path: str | Path = ROOT_DIR / "outputs" / "evaluacion_predicciones.csv",
    output_contrato_csv_path: str | Path | None = None,
    serving_dir: str | Path = ROOT_DIR / "data" / "serving",
    rules_path: str | Path = DEFAULT_RULES_PATH,
    gps_tramos_path: str | Path | None = None,
    gps_eventos_path: str | Path | None = None,
    ingesta_log_path: str | Path | None = None,
    gps_tramos_nov8_path: str | Path | None = None,
    gps_eventos_nov8_path: str | Path | None = None,
    ingesta_log_nov8_path: str | Path | None = None,
    cuota_template_path: str | Path | None = None,
    output_cuota_csv_path: str | Path | None = None,
) -> dict[str, Any]:
    """Ejecuta el pipeline end-to-end (Entregable 1 + Entregable 2 opcional) y devuelve métricas y rutas."""
    t0 = time.perf_counter()
    rules = load_rules(rules_path)
    df_clean = load_and_clean_excel(excel_path)
    template = pd.read_csv(template_path)
    template_clients = template["codigo_cliente"].astype(str).str.strip().tolist()

    # 1) Entregable 1 (Contrato, 492 filas) — estrictamente datos <= 2026-11-01
    base_tramos_df, base_eventos_df, base_ingesta_log = _load_optional_gps_inputs(
        gps_tramos_path=gps_tramos_path,
        gps_eventos_path=gps_eventos_path,
        ingesta_log_path=ingesta_log_path,
    )
    e1_tramos_df, e1_eventos_df = _filter_gps_strict_cutoff(
        base_tramos_df, base_eventos_df, cutoff_date=FINAL_CUTOFF
    )

    score_df, final_model, feature_cols, val_summary = train_and_score_full_pipeline(
        df_clean=df_clean,
        template_clients=template_clients,
        tramos_df=e1_tramos_df,
        eventos_df=e1_eventos_df,
        ingesta_log=base_ingesta_log,
        top_frac=rules.umbrales.top_riesgo_frac,
        km_minimo_operativo=rules.umbrales.km_minimo_operativo_diario,
        parada_larga_horas=rules.umbrales.parada_larga_horas,
    )

    items, distribucion_carriles = build_triage_and_explanations(
        score_df=score_df,
        model=final_model,
        feature_cols=feature_cols,
        rules=rules,
    )

    out_csv = export_predictions_csv(
        score_df=score_df,
        template_path=template_path,
        output_csv_path=output_csv_path,
    )
    if output_contrato_csv_path is not None and Path(output_contrato_csv_path) != Path(output_csv_path):
        export_predictions_csv(
            score_df=score_df,
            template_path=template_path,
            output_csv_path=output_contrato_csv_path,
        )

    # 2) Entregable 2 (Cuota, 702 filas) — Contratos Elegibles + GPS incremental hasta 2026-11-08
    cuota_summary: dict[str, Any] | None = None
    out_cuota_csv_p: Path | None = None
    cuota_tpl_p = Path(cuota_template_path) if cuota_template_path is not None else None
    n_cuota_predictions = 0

    if cuota_tpl_p is not None and cuota_tpl_p.exists():
        nov8_tramos_df, nov8_eventos_df, nov8_ingesta_log = _load_optional_gps_inputs(
            gps_tramos_path=gps_tramos_nov8_path,
            gps_eventos_path=gps_eventos_nov8_path,
            ingesta_log_path=ingesta_log_nov8_path,
        )
        e2_tramos_df, e2_eventos_df, e2_ingesta_log, has_nov8_gps = merge_gps_incremental(
            base_tramos=base_tramos_df,
            base_eventos=base_eventos_df,
            base_log=base_ingesta_log,
            nov8_tramos=nov8_tramos_df,
            nov8_eventos=nov8_eventos_df,
            nov8_log=nov8_ingesta_log,
        )
        cuota_template_df = pd.read_csv(cuota_tpl_p)
        score_cuota_df, _, _, cuota_summary = train_and_score_cuota_pipeline(
            df_clean=df_clean,
            cuota_template=cuota_template_df,
            tramos_df=e2_tramos_df,
            eventos_df=e2_eventos_df,
            ingesta_log=e2_ingesta_log,
            base_ingesta_log=base_ingesta_log,
            has_nov8_gps=has_nov8_gps,
            top_frac=rules.umbrales.top_riesgo_frac,
            km_minimo_operativo=rules.umbrales.km_minimo_operativo_diario,
            parada_larga_horas=rules.umbrales.parada_larga_horas,
        )
        out_cuota_csv_p = (
            Path(output_cuota_csv_path)
            if output_cuota_csv_path is not None
            else Path(output_csv_path).parent / "predicciones_cuota.csv"
        )
        out_cuota = export_cuota_predictions_csv(
            score_cuota_df=score_cuota_df,
            template_path=cuota_tpl_p,
            output_csv_path=out_cuota_csv_p,
        )
        n_cuota_predictions = int(len(out_cuota))
        items = attach_cuota_predictions_to_items(items, score_cuota_df)

    json_paths = export_serving_bundle(
        items=items,
        distribucion_carriles=distribucion_carriles,
        val_summary=val_summary,
        serving_dir=serving_dir,
        regla_negocio_activa=rules.regla_negocio_activa,
        cuota_summary=cuota_summary,
    )
    validate_all_outputs(
        csv_path=output_csv_path,
        template_path=template_path,
        serving_dir=serving_dir,
        cuota_csv_path=out_cuota_csv_p,
        cuota_template_path=cuota_tpl_p if out_cuota_csv_p is not None else None,
    )

    elapsed = round(time.perf_counter() - t0, 2)
    n_protegidos = sum(1 for item in items if item.get("protegido"))
    n_top20 = sum(1 for item in items if item.get("en_top_20"))
    result: dict[str, Any] = {
        "elapsed_seconds": elapsed,
        "output_csv_path": str(output_csv_path),
        "output_contrato_csv_path": str(output_contrato_csv_path) if output_contrato_csv_path else str(output_csv_path),
        "output_cuota_csv_path": str(out_cuota_csv_p) if out_cuota_csv_p else None,
        "alertas_json_path": str(json_paths["alertas_cobranza"]),
        "summary_json_path": str(json_paths["resumen_modelo"]),
        "n_predictions": int(len(out_csv)),
        "n_cuota_predictions": n_cuota_predictions,
        "n_items": len(items),
        "n_top20": n_top20,
        "n_protegidos": n_protegidos,
        "val_summary": val_summary,
        "cuota_summary": cuota_summary,
    }
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Pipeline Data & ML — Millennium (Entregable 1 + Entregable 2)")
    parser.add_argument(
        "--excel",
        default=str(DEFAULT_EXCEL_PATH),
        help="Ruta al Excel de cuotas y pagos.",
    )
    parser.add_argument(
        "--template",
        default=str(ROOT_DIR / "plantilla_predicciones.csv"),
        help="Ruta a plantilla_predicciones.csv (Entregable 1).",
    )
    parser.add_argument(
        "--output-csv",
        default=str(ROOT_DIR / "outputs" / "evaluacion_predicciones.csv"),
        help="Ruta del CSV de predicciones por contrato (compatibilidad v1.5).",
    )
    parser.add_argument(
        "--output-contrato-csv",
        default=str(DEFAULT_CONTRATO_OUTPUT_CSV_PATH),
        help="Ruta oficial Entregable 1 (predicciones_contrato.csv).",
    )
    parser.add_argument(
        "--cuota-template",
        default=str(DEFAULT_CUOTA_TEMPLATE_PATH),
        help="Ruta a plantilla_predicciones_cuota.csv (Entregable 2).",
    )
    parser.add_argument(
        "--output-cuota-csv",
        default=str(DEFAULT_CUOTA_OUTPUT_CSV_PATH),
        help="Ruta oficial Entregable 2 (predicciones_cuota.csv).",
    )
    parser.add_argument(
        "--skip-cuota",
        action="store_true",
        help="Omite Entregable 2 y corre solo Entregable 1.",
    )
    parser.add_argument(
        "--serving-dir",
        default=str(ROOT_DIR / "data" / "serving"),
        help="Carpeta destino para los JSON de serving.",
    )
    parser.add_argument(
        "--rules",
        default=str(DEFAULT_RULES_PATH),
        help="Ruta a config/reglas_cobranza.json.",
    )
    parser.add_argument(
        "--gps-tramos",
        default=str(DEFAULT_GPS_TRAMOS_PATH),
        help="Ruta a gps_tramos.parquet base (sept-oct).",
    )
    parser.add_argument(
        "--gps-eventos",
        default=str(DEFAULT_GPS_EVENTOS_PATH),
        help="Ruta a gps_eventos.parquet base (sept-oct).",
    )
    parser.add_argument(
        "--ingesta-log",
        default=str(DEFAULT_INGESTA_LOG_PATH),
        help="Ruta a ingesta_log.json base (sept-oct).",
    )
    parser.add_argument(
        "--gps-tramos-nov8",
        default=str(DEFAULT_GPS_TRAMOS_NOV8_PATH),
        help="Ruta a gps_tramos_nov8.parquet incremental (2-8 nov).",
    )
    parser.add_argument(
        "--gps-eventos-nov8",
        default=str(DEFAULT_GPS_EVENTOS_NOV8_PATH),
        help="Ruta a gps_eventos_nov8.parquet incremental (2-8 nov).",
    )
    parser.add_argument(
        "--ingesta-log-nov8",
        default=str(DEFAULT_INGESTA_LOG_NOV8_PATH),
        help="Ruta a ingesta_log_nov8.json incremental (2-8 nov).",
    )
    args = parser.parse_args()

    result = run_pipeline(
        excel_path=args.excel,
        template_path=args.template,
        output_csv_path=args.output_csv,
        output_contrato_csv_path=args.output_contrato_csv,
        serving_dir=args.serving_dir,
        rules_path=args.rules,
        gps_tramos_path=args.gps_tramos,
        gps_eventos_path=args.gps_eventos,
        ingesta_log_path=args.ingesta_log,
        gps_tramos_nov8_path=args.gps_tramos_nov8,
        gps_eventos_nov8_path=args.gps_eventos_nov8,
        ingesta_log_nov8_path=args.ingesta_log_nov8,
        cuota_template_path=None if args.skip_cuota else args.cuota_template,
        output_cuota_csv_path=None if args.skip_cuota else args.output_cuota_csv,
    )
    vs = result["val_summary"]
    print(f"Pipeline E1 ({vs['modo_modelo']}) completado en {result['elapsed_seconds']}s")
    print(f"Entregable 1 (Contrato): {result['n_predictions']} filas -> {result['output_contrato_csv_path']}")
    print(
        f"Serving v1.5 exportado: {result['n_items']} contratos "
        f"({result['n_top20']} Top 20%, {result['n_protegidos']} protegidos) -> "
        f"{Path(result['summary_json_path']).parent}"
    )
    print(f"Recall@20% E1 Global Baseline (Solo Pagos):  {vs['recall_top20_solo_pagos']:.4f}")
    if vs.get("recall_top20_nuevos_solo_pagos") is not None:
        print(f"Recall@20% E1 Nuevos Baseline (Solo Pagos):  {vs['recall_top20_nuevos_solo_pagos']:.4f}")
    if vs.get("recall_top20_pagos_y_gps") is not None:
        print(f"Recall@20% E1 Global Pagos + GPS:            {vs['recall_top20_pagos_y_gps']:.4f}")
        print(f"Uplift E1 Global GPS (p.p.):                 {vs['uplift_global_pp']:+.2f}")
    print(f"ROC-AUC E1 Baseline (Solo Pagos):            {vs['roc_auc_solo_pagos']}")
    for fold in vs["folds"]:
        print(
            f"  Fold E1 {fold['fecha_corte']}: "
            f"Recall@20%={fold['recall_top20']:.4f}, "
            f"AUC={fold['roc_auc']}, "
            f"pos={fold['positivos_val']}/{fold['n_val']}"
        )

    cs = result.get("cuota_summary")
    if cs:
        print("-" * 60)
        print(f"Entregable 2 ({cs['modo_modelo_cuota']}): {result['n_cuota_predictions']} cuotas -> {result['output_cuota_csv_path']}")
        print(
            f"Contratos Elegibles: {cs['total_contratos_elegibles']} | "
            f"Cuotas Top 20%: {cs['cuotas_top_20']} | "
            f"Prepagadas forzadas a 0.0: {cs['cuotas_prepagadas_forzadas_cero']}"
        )
        print(f"Recall@20% E2 Cuota Solo Pagos:              {cs['recall_top20_cuota_solo_pagos']:.4f}")
        if cs.get("recall_top20_cuota_pagos_y_gps_t") is not None:
            print(f"Recall@20% E2 Cuota Pagos + GPS (t):         {cs['recall_top20_cuota_pagos_y_gps_t']:.4f}")
        if cs.get("recall_top20_cuota_pagos_y_gps_t7") is not None:
            print(f"Recall@20% E2 Cuota Pagos + GPS (t+7d Nov8): {cs['recall_top20_cuota_pagos_y_gps_t7']:.4f}")
        print(f"ROC-AUC E2 Cuota Solo Pagos:                 {cs['roc_auc_cuota_solo_pagos']}")
        for fold in cs["folds_cuota"]:
            print(
                f"  Fold Cuota {fold['fecha_corte']}: "
                f"Recall@20%={fold['recall_top20_cuota']:.4f}, "
                f"AUC={fold['roc_auc_cuota']}, "
                f"pos={fold['positivos_val']}/{fold['n_val_cuotas']}"
            )


if __name__ == "__main__":
    main()
