"""Pipeline predictivo del Entregable 2 (granularidad por Cuota, Contratos Elegibles y GPS hasta 8 nov)."""
from __future__ import annotations

from pathlib import Path
from typing import Any

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

from ml.clean_excel import snapshot_as_of
from ml.features_gps import GPS_FEATURE_COLS, build_gps_features
from ml.features_pagos import build_payment_features
from ml.train_validate import (
    BASELINE_FEATURES,
    FINAL_CUTOFF,
    MATURE_CUTOFFS,
    _top_importances,
    make_lgbm_model,
    recall_at_top_k,
)

CUOTA_EXTRA_FEATURES = [
    "n_cuota",
    "dias_hasta_vencimiento",
    "horizonte_semana",
    "dia_semana_vencimiento",
    "cuota_ya_pagada_al_corte",
    "cuota_tiene_pago_parcial_al_corte",
    "cuota_h1_prepagada",
    "cuota_h1_tiene_pago",
]

CUOTA_BASELINE_FEATURES = BASELINE_FEATURES + CUOTA_EXTRA_FEATURES
CUOTA_FULL_FEATURES = CUOTA_BASELINE_FEATURES + GPS_FEATURE_COLS


def get_mora_al_corte_clients(df_clean: pd.DataFrame, cutoff_date: pd.Timestamp) -> set[str]:
    """Contratos en Mora al Corte: al menos una cuota con fecha_esperada <= corte - 7d sin completar.

    Incluye explícitamente las cuotas marcadas como `Refinanciada`, según la regla oficial del 30 nov.
    """
    cutoff = pd.Timestamp(cutoff_date).normalize()
    snap = snapshot_as_of(df_clean, cutoff)
    mora_limit = cutoff - pd.Timedelta(days=7)
    in_mora = snap[(snap["fecha_esperada"] <= mora_limit) & (~snap["pagada_al_corte"])]
    return set(in_mora["codigo_cliente"].astype(str).unique().tolist())


def _filter_window_14d(df: pd.DataFrame, cutoff: pd.Timestamp) -> pd.DataFrame:
    """Filtra cuotas no refinanciadas cuya fecha esperada cae en (cutoff, cutoff + 14d]."""
    return df[
        (df["fecha_esperada"] > cutoff)
        & (df["fecha_esperada"] <= cutoff + pd.Timedelta(days=14))
        & (~df["is_refinanciada"])
    ]


def get_eligible_clients_as_of(df_clean: pd.DataFrame, cutoff_date: pd.Timestamp) -> list[str]:
    """Contratos Elegibles al corte: con cuotas en (corte, corte+14d] y que NO están en Mora al Corte."""
    cutoff = pd.Timestamp(cutoff_date).normalize()
    future_14d = _filter_window_14d(df_clean, cutoff)
    candidates = set(future_14d["codigo_cliente"].astype(str).unique().tolist())
    mora_clients = get_mora_al_corte_clients(df_clean, cutoff)
    return sorted(candidates - mora_clients)


def _merge_ingesta_logs_for_nov8(
    base_log: dict[str, Any] | None,
    nov8_log: dict[str, Any] | None,
) -> dict[str, Any] | None:
    """Combina logs para inferencia al 8 nov sin enmascarar errores HTTP de la semana 2–8 nov."""
    if not base_log and not nov8_log:
        return None
    merged_unidades: dict[str, Any] = {}
    base_units = (base_log or {}).get("unidades") or {}
    nov8_units = (nov8_log or {}).get("unidades") or {}
    all_codes = set(base_units.keys()) | set(nov8_units.keys())
    for code in all_codes:
        b = base_units.get(code)
        n = nov8_units.get(code)
        if n is not None and n.get("status_code") != 200:
            # Preservar fallo HTTP de la semana 2-8 nov para no confundirlo con silencio del vehículo
            merged_unidades[code] = dict(n)
        elif n is not None and b is not None:
            merged_unidades[code] = {
                **b,
                "status_code": 200 if b.get("status_code") == 200 else b.get("status_code"),
                "n_tramos": int(b.get("n_tramos", 0)) + int(n.get("n_tramos", 0)),
                "n_eventos": int(b.get("n_eventos", 0)) + int(n.get("n_eventos", 0)),
            }
        else:
            merged_unidades[code] = dict(n if n is not None else b)
    return {
        "schema_version": "1.5",
        "fecha_corte_lima": (nov8_log or base_log or {}).get("fecha_corte_lima"),
        "unidades": merged_unidades,
    }


def merge_gps_incremental(
    base_tramos: pd.DataFrame | None,
    base_eventos: pd.DataFrame | None,
    base_log: dict[str, Any] | None,
    nov8_tramos: pd.DataFrame | None,
    nov8_eventos: pd.DataFrame | None,
    nov8_log: dict[str, Any] | None,
) -> tuple[pd.DataFrame | None, pd.DataFrame | None, dict[str, Any] | None, bool]:
    """Combina los Parquet base (sept-oct) con los incrementales (2-8 nov) sin mutar archivos en disco.

    Si falta el Parquet base (sept-oct), cae a fallback Solo Pagos para evitar entrenar folds
    históricos con features GPS 100% NaN.
    """
    if base_tramos is None or base_tramos.empty:
        return None, None, None, False

    tramos_parts = [df for df in (base_tramos, nov8_tramos) if df is not None and not df.empty]
    eventos_parts = [df for df in (base_eventos, nov8_eventos) if df is not None and not df.empty]

    merged_tramos = pd.concat(tramos_parts, ignore_index=True)
    dedup_cols = [c for c in ("codigo_unidad", "timestamp_inicio_lima") if c in merged_tramos.columns]
    if dedup_cols:
        merged_tramos = merged_tramos.drop_duplicates(subset=dedup_cols, keep="last").reset_index(drop=True)

    merged_eventos: pd.DataFrame | None = None
    if eventos_parts:
        merged_eventos = pd.concat(eventos_parts, ignore_index=True)
        dedup_ev = [c for c in ("codigo_unidad", "event_id") if c in merged_eventos.columns]
        if dedup_ev:
            merged_eventos = merged_eventos.drop_duplicates(subset=dedup_ev, keep="last").reset_index(drop=True)

    has_nov8_gps = False
    if "fecha_lima" in merged_tramos.columns:
        max_fecha = pd.to_datetime(merged_tramos["fecha_lima"], errors="coerce").max()
        has_nov8_gps = bool(pd.notna(max_fecha) and max_fecha > FINAL_CUTOFF)
    elif "timestamp_inicio_lima" in merged_tramos.columns:
        max_ts = pd.to_datetime(merged_tramos["timestamp_inicio_lima"], errors="coerce").max()
        if pd.notna(max_ts):
            max_naive = max_ts.tz_localize(None) if max_ts.tzinfo is not None else max_ts
            has_nov8_gps = bool(max_naive > FINAL_CUTOFF + pd.Timedelta(days=1) - pd.Timedelta(seconds=1))

    score_log = _merge_ingesta_logs_for_nov8(base_log, nov8_log) if has_nov8_gps else base_log
    return merged_tramos, merged_eventos, score_log, has_nov8_gps


def build_cuota_features(
    df_clean: pd.DataFrame,
    cutoff_date: pd.Timestamp,
    cuota_template: pd.DataFrame | None = None,
) -> pd.DataFrame:
    """Construye features a nivel (Contrato Elegible, Cuota) estrictamente al corte `cutoff_date`."""
    cutoff = pd.Timestamp(cutoff_date).normalize()
    snap = snapshot_as_of(df_clean, cutoff)

    if cuota_template is None:
        eligible_clients = get_eligible_clients_as_of(df_clean, cutoff)
        win = _filter_window_14d(snap[snap["codigo_cliente"].isin(eligible_clients)], cutoff).copy()
        base_rows = win[
            [
                "codigo_cliente",
                "num_cuota",
                "fecha_esperada",
                "pagada_al_corte",
                "tiene_pago_al_corte",
            ]
        ].rename(columns={"num_cuota": "n_cuota"})
    else:
        tpl = cuota_template.copy()
        tpl["codigo_cliente"] = tpl["codigo_cliente"].astype(str).str.strip()
        tpl["n_cuota"] = pd.to_numeric(tpl["n_cuota"], errors="raise").astype(int)
        tpl["fecha_esperada"] = pd.to_datetime(tpl["fecha_esperada"], errors="raise")

        snap_key = snap[
            ["codigo_cliente", "num_cuota", "pagada_al_corte", "tiene_pago_al_corte"]
        ].rename(columns={"num_cuota": "n_cuota"})
        snap_key = snap_key.drop_duplicates(subset=["codigo_cliente", "n_cuota"], keep="last")

        base_rows = tpl[["codigo_cliente", "n_cuota", "fecha_esperada"]].merge(
            snap_key, on=["codigo_cliente", "n_cuota"], how="left"
        )
        base_rows["pagada_al_corte"] = base_rows["pagada_al_corte"].fillna(False).astype(bool)
        base_rows["tiene_pago_al_corte"] = base_rows["tiene_pago_al_corte"].fillna(False).astype(bool)

    if base_rows.empty:
        return pd.DataFrame()

    base_rows["dias_hasta_vencimiento"] = (base_rows["fecha_esperada"] - cutoff).dt.days.astype(int)
    base_rows["horizonte_semana"] = np.where(base_rows["dias_hasta_vencimiento"] <= 7, 1, 2).astype(int)
    base_rows["dia_semana_vencimiento"] = base_rows["fecha_esperada"].dt.dayofweek.astype(int)
    base_rows["cuota_ya_pagada_al_corte"] = base_rows["pagada_al_corte"].astype(int)
    base_rows["cuota_tiene_pago_parcial_al_corte"] = (
        base_rows["tiene_pago_al_corte"] & (~base_rows["pagada_al_corte"])
    ).astype(int)

    # Estado de la cuota h=1 para informar también a la fila h=2 del mismo Contrato
    h1_rows = base_rows[base_rows["horizonte_semana"] == 1].drop_duplicates("codigo_cliente")
    h1_prep_map = h1_rows.set_index("codigo_cliente")["cuota_ya_pagada_al_corte"].to_dict()
    h1_pay_map = h1_rows.set_index("codigo_cliente")["tiene_pago_al_corte"].astype(int).to_dict()
    base_rows["cuota_h1_prepagada"] = base_rows["codigo_cliente"].map(h1_prep_map).fillna(0).astype(int)
    base_rows["cuota_h1_tiene_pago"] = base_rows["codigo_cliente"].map(h1_pay_map).fillna(0).astype(int)

    clients = base_rows["codigo_cliente"].drop_duplicates().tolist()
    pay_feats = build_payment_features(df_clean, cutoff_date=cutoff, target_clients=clients)

    merged = base_rows.merge(pay_feats, on="codigo_cliente", how="left")
    merged["fecha_esperada_str"] = merged["fecha_esperada"].dt.strftime("%Y-%m-%d")
    return merged


def compute_cuota_target(
    df_clean: pd.DataFrame,
    cutoff_date: pd.Timestamp,
    data_horizon_date: pd.Timestamp = FINAL_CUTOFF,
) -> pd.DataFrame:
    """Calcula target por cuota: 1 si dias_atraso >= 7 o sigue impaga cuando fecha_esperada + 7d <= horizonte."""
    cutoff = pd.Timestamp(cutoff_date).normalize()
    horizon = pd.Timestamp(data_horizon_date).normalize()

    win = _filter_window_14d(df_clean, cutoff).copy()

    completed_ge7 = win["dias_atraso"].notna() & (win["dias_atraso"] >= 7)
    uncompleted_ge7 = win["dias_atraso"].isna() & (
        win["fecha_esperada"] + pd.Timedelta(days=7) <= horizon
    )
    win["target_cuota"] = (completed_ge7 | uncompleted_ge7).astype(int)
    out = win[["codigo_cliente", "num_cuota", "target_cuota"]].rename(columns={"num_cuota": "n_cuota"})
    return out.drop_duplicates(subset=["codigo_cliente", "n_cuota"], keep="last")


def _merge_gps_for_cuota_cutoff(
    cuota_feats: pd.DataFrame,
    tramos_df: pd.DataFrame | None,
    eventos_df: pd.DataFrame | None,
    ingesta_log: dict[str, Any] | None,
    gps_cutoff: pd.Timestamp,
    km_minimo_operativo: float = 5.0,
    parada_larga_horas: float = 48.0,
) -> pd.DataFrame:
    if tramos_df is None or cuota_feats.empty:
        return cuota_feats
    unit_codes = cuota_feats["codigo_unidad"].dropna().astype(str).unique().tolist()
    gps_feats = build_gps_features(
        tramos_df=tramos_df,
        eventos_df=eventos_df,
        ingesta_log=ingesta_log,
        cutoff_date=gps_cutoff,
        unit_codes=unit_codes,
        km_minimo_operativo=km_minimo_operativo,
        parada_larga_horas=parada_larga_horas,
    )
    gps_cols = [c for c in gps_feats.columns if c != "fecha_corte"]
    return cuota_feats.merge(gps_feats[gps_cols], on="codigo_unidad", how="left")


def build_cuota_panel_dataset(
    df_clean: pd.DataFrame,
    cutoffs: list[pd.Timestamp] = MATURE_CUTOFFS,
    data_horizon_date: pd.Timestamp = FINAL_CUTOFF,
    tramos_df: pd.DataFrame | None = None,
    eventos_df: pd.DataFrame | None = None,
    ingesta_log: dict[str, Any] | None = None,
    gps_offset_days: int = 0,
    km_minimo_operativo: float = 5.0,
    parada_larga_horas: float = 48.0,
) -> pd.DataFrame:
    """Construye el panel de entrenamiento/validación por Cuota para Contratos Elegibles."""
    frames: list[pd.DataFrame] = []
    for cutoff in cutoffs:
        feats = build_cuota_features(df_clean, cutoff_date=cutoff)
        if feats.empty:
            continue
        gps_cutoff = cutoff + pd.Timedelta(days=gps_offset_days)
        feats = _merge_gps_for_cuota_cutoff(
            feats,
            tramos_df=tramos_df,
            eventos_df=eventos_df,
            ingesta_log=ingesta_log,
            gps_cutoff=gps_cutoff,
            km_minimo_operativo=km_minimo_operativo,
            parada_larga_horas=parada_larga_horas,
        )
        targets = compute_cuota_target(df_clean, cutoff, data_horizon_date=data_horizon_date)
        feats = feats.merge(targets, on=["codigo_cliente", "n_cuota"], how="inner")
        feats["target"] = feats["target_cuota"].astype(int)
        feats["cutoff_ts"] = cutoff
        frames.append(feats)
    return pd.concat(frames, ignore_index=True) if frames else pd.DataFrame()


def _evaluate_cuota_rolling_origin(
    panel: pd.DataFrame,
    feature_cols: list[str],
    cutoffs: list[pd.Timestamp],
    top_frac: float = 0.20,
) -> tuple[list[dict[str, Any]], float, float | None]:
    """Evalúa Recall@20% y ROC-AUC por Cuota en validación temporal rolling-origin."""
    fold_results: list[dict[str, Any]] = []
    for val_cutoff in cutoffs[1:]:
        train_df = panel[panel["cutoff_ts"] < val_cutoff]
        val_df = panel[panel["cutoff_ts"] == val_cutoff]
        if train_df.empty or val_df.empty:
            continue

        model = make_lgbm_model()
        model.fit(train_df[feature_cols], train_df["target"])
        probs = model.predict_proba(val_df[feature_cols])[:, 1]
        probs = np.where(val_df["cuota_ya_pagada_al_corte"].to_numpy() == 1, 0.0, probs)

        y_val = val_df["target"].to_numpy()
        rec20 = recall_at_top_k(y_val, probs, top_frac=top_frac)
        auc = float(roc_auc_score(y_val, probs)) if len(np.unique(y_val)) > 1 else np.nan

        fold_results.append(
            {
                "fecha_corte": val_cutoff.strftime("%Y-%m-%d"),
                "n_train_cuotas": int(len(train_df)),
                "n_val_cuotas": int(len(val_df)),
                "positivos_val": int(y_val.sum()),
                "tasa_positivos_val": round(float(y_val.mean()), 4),
                "recall_top20_cuota": round(rec20, 4),
                "roc_auc_cuota": round(auc, 4) if not np.isnan(auc) else None,
            }
        )

    mean_recall = float(np.mean([f["recall_top20_cuota"] for f in fold_results])) if fold_results else 0.0
    valid_aucs = [f["roc_auc_cuota"] for f in fold_results if f["roc_auc_cuota"] is not None]
    mean_auc = float(np.mean(valid_aucs)) if valid_aucs else None
    return (
        fold_results,
        round(mean_recall, 4),
        (round(mean_auc, 4) if mean_auc is not None else None),
    )


def train_and_score_cuota_pipeline(
    df_clean: pd.DataFrame,
    cuota_template: pd.DataFrame,
    tramos_df: pd.DataFrame | None = None,
    eventos_df: pd.DataFrame | None = None,
    ingesta_log: dict[str, Any] | None = None,
    base_ingesta_log: dict[str, Any] | None = None,
    has_nov8_gps: bool = False,
    cutoffs: list[pd.Timestamp] = MATURE_CUTOFFS,
    final_cutoff: pd.Timestamp = FINAL_CUTOFF,
    top_frac: float = 0.20,
    km_minimo_operativo: float = 5.0,
    parada_larga_horas: float = 48.0,
) -> tuple[pd.DataFrame, lgb.LGBMClassifier, list[str], dict[str, Any]]:
    """Entrena y puntúa el modelo unificado por Cuota (Entregable 2).

    - Sin GPS: Baseline Solo Pagos por Cuota.
    - Con GPS hasta 1 nov: Pagos + GPS alineado a `t`.
    - Con GPS hasta 8 nov: compara Solo Pagos vs. GPS(`t`) vs. GPS(`t+7d`) y puntúa con GPS(`t+7d`).
    """
    hist_log = base_ingesta_log if base_ingesta_log is not None else ingesta_log
    panel_base = build_cuota_panel_dataset(
        df_clean=df_clean,
        cutoffs=cutoffs,
        tramos_df=tramos_df,
        eventos_df=eventos_df,
        ingesta_log=hist_log,
        gps_offset_days=0,
        km_minimo_operativo=km_minimo_operativo,
        parada_larga_horas=parada_larga_horas,
    )
    base_folds, base_recall, base_auc = _evaluate_cuota_rolling_origin(
        panel_base, feature_cols=CUOTA_BASELINE_FEATURES, cutoffs=cutoffs, top_frac=top_frac
    )

    gps_t_recall: float | None = None
    gps_t_auc: float | None = None
    gps_t7_recall: float | None = None
    gps_t7_auc: float | None = None
    active_folds = base_folds

    if tramos_df is None:
        modo = "CUOTA_BASELINE_SOLO_PAGOS"
        active_features = list(CUOTA_BASELINE_FEATURES)
        active_panel = panel_base
        gps_score_cutoff = final_cutoff
        fecha_corte_gps: str | None = None
    else:
        gps_t_folds, gps_t_recall, gps_t_auc = _evaluate_cuota_rolling_origin(
            panel_base, feature_cols=CUOTA_FULL_FEATURES, cutoffs=cutoffs, top_frac=top_frac
        )
        if has_nov8_gps:
            panel_t7 = build_cuota_panel_dataset(
                df_clean=df_clean,
                cutoffs=cutoffs,
                tramos_df=tramos_df,
                eventos_df=eventos_df,
                ingesta_log=hist_log,
                gps_offset_days=7,
                km_minimo_operativo=km_minimo_operativo,
                parada_larga_horas=parada_larga_horas,
            )
            gps_t7_folds, gps_t7_recall, gps_t7_auc = _evaluate_cuota_rolling_origin(
                panel_t7, feature_cols=CUOTA_FULL_FEATURES, cutoffs=cutoffs, top_frac=top_frac
            )
            modo = "CUOTA_PAGOS_Y_GPS_NOV8"
            active_features = list(CUOTA_FULL_FEATURES)
            active_panel = panel_t7
            gps_score_cutoff = final_cutoff + pd.Timedelta(days=7)
            fecha_corte_gps = gps_score_cutoff.strftime("%Y-%m-%d")
            active_folds = [
                {
                    **bf,
                    "recall_top20_cuota_solo_pagos": bf["recall_top20_cuota"],
                    "recall_top20_cuota_gps_t": gf["recall_top20_cuota"],
                    "recall_top20_cuota_gps_t7": gf7["recall_top20_cuota"],
                    "roc_auc_cuota_gps_t7": gf7["roc_auc_cuota"],
                }
                for bf, gf, gf7 in zip(base_folds, gps_t_folds, gps_t7_folds)
            ]
        else:
            modo = "CUOTA_PAGOS_Y_GPS_NOV1"
            active_features = list(CUOTA_FULL_FEATURES)
            active_panel = panel_base
            gps_score_cutoff = final_cutoff
            fecha_corte_gps = final_cutoff.strftime("%Y-%m-%d")
            active_folds = [
                {
                    **bf,
                    "recall_top20_cuota_solo_pagos": bf["recall_top20_cuota"],
                    "recall_top20_cuota_gps_t": gf["recall_top20_cuota"],
                    "roc_auc_cuota_gps_t": gf["roc_auc_cuota"],
                }
                for bf, gf in zip(base_folds, gps_t_folds)
            ]

    final_model = make_lgbm_model()
    final_model.fit(active_panel[active_features], active_panel["target"])

    score_df = build_cuota_features(
        df_clean, cutoff_date=final_cutoff, cuota_template=cuota_template
    )
    if tramos_df is not None:
        score_df = _merge_gps_for_cuota_cutoff(
            score_df,
            tramos_df=tramos_df,
            eventos_df=eventos_df,
            ingesta_log=ingesta_log,
            gps_cutoff=gps_score_cutoff,
            km_minimo_operativo=km_minimo_operativo,
            parada_larga_horas=parada_larga_horas,
        )

    probs = final_model.predict_proba(score_df[active_features])[:, 1]
    probs = np.where(score_df["cuota_ya_pagada_al_corte"].to_numpy() == 1, 0.0, probs)
    score_df["probabilidad"] = np.round(np.clip(probs, 0.0, 1.0), 6)

    # Top 20% global sobre las 702 cuotas
    k_top = max(1, int(np.ceil(len(score_df) * top_frac)))
    order = np.argsort(-score_df["probabilidad"].to_numpy(dtype=float), kind="mergesort")
    top_mask = np.zeros(len(score_df), dtype=bool)
    top_mask[order[:k_top]] = True
    score_df["en_top_20_cuotas"] = top_mask

    summary: dict[str, Any] = {
        "modo_modelo_cuota": modo,
        "fecha_corte_pagos": final_cutoff.strftime("%Y-%m-%d"),
        "fecha_corte_gps": fecha_corte_gps,
        "total_contratos_elegibles": int(score_df["codigo_cliente"].nunique()),
        "total_cuotas_evaluadas": int(len(score_df)),
        "cuotas_top_20": int(score_df["en_top_20_cuotas"].sum()),
        "cuotas_prepagadas_forzadas_cero": int((score_df["cuota_ya_pagada_al_corte"] == 1).sum()),
        "recall_top20_cuota_solo_pagos": base_recall,
        "roc_auc_cuota_solo_pagos": base_auc,
        "recall_top20_cuota_pagos_y_gps_t": gps_t_recall,
        "roc_auc_cuota_pagos_y_gps_t": gps_t_auc,
        "recall_top20_cuota_pagos_y_gps_t7": gps_t7_recall,
        "roc_auc_cuota_pagos_y_gps_t7": gps_t7_auc,
        "uplift_gps_t_pp": (
            round((gps_t_recall - base_recall) * 100.0, 2) if gps_t_recall is not None else None
        ),
        "uplift_gps_t7_pp": (
            round((gps_t7_recall - base_recall) * 100.0, 2) if gps_t7_recall is not None else None
        ),
        "n_cortes_entrenamiento": len(cutoffs),
        "n_filas_panel_cuota": int(len(active_panel)),
        "top_features_cuota": _top_importances(final_model, active_features),
        "folds_cuota": active_folds,
    }
    return score_df, final_model, active_features, summary


def export_cuota_predictions_csv(
    score_cuota_df: pd.DataFrame,
    template_path: str | Path,
    output_csv_path: str | Path,
) -> pd.DataFrame:
    """Exporta `predicciones_cuota.csv` respetando exactamente orden y columnas de la plantilla (702 filas)."""
    template = pd.read_csv(template_path)
    expected_cols = ["codigo_cliente", "n_cuota", "fecha_esperada", "probabilidad"]
    if list(template.columns) != expected_cols:
        raise ValueError(
            f"Columnas inesperadas en plantilla de cuotas: {list(template.columns)} != {expected_cols}"
        )

    score_key = score_cuota_df[["codigo_cliente", "n_cuota", "probabilidad"]].copy()
    score_key["codigo_cliente"] = score_key["codigo_cliente"].astype(str).str.strip()
    score_key["n_cuota"] = pd.to_numeric(score_key["n_cuota"], errors="raise").astype(int)

    out = template[["codigo_cliente", "n_cuota", "fecha_esperada"]].copy()
    out["codigo_cliente"] = out["codigo_cliente"].astype(str).str.strip()
    out["n_cuota"] = pd.to_numeric(out["n_cuota"], errors="raise").astype(int)
    out = out.merge(score_key, on=["codigo_cliente", "n_cuota"], how="left")

    if len(out) != len(template):
        raise ValueError(f"Conteo de filas inválido en cuota CSV: {len(out)} != {len(template)}")
    if out["probabilidad"].isna().any():
        missing = out[out["probabilidad"].isna()][["codigo_cliente", "n_cuota"]].head(5).to_dict("records")
        raise ValueError(f"Hay cuotas sin probabilidad predicha: {missing}")
    if ((out["probabilidad"] < 0.0) | (out["probabilidad"] > 1.0)).any():
        raise ValueError("Existen probabilidades por cuota fuera del rango [0, 1].")
    if out.duplicated(subset=["codigo_cliente", "n_cuota"]).any():
        raise ValueError("Existen pares (codigo_cliente, n_cuota) duplicados en el CSV de cuotas.")

    output_path = Path(output_csv_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(output_path, index=False)
    return out
