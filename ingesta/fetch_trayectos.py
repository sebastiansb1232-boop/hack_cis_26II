"""Extractor batch de recorridos históricos (últimos 14 días al corte 2026-11-01) para el mapa interno autenticado.

Cumplimiento estricto AGENTS.md (Regla 3.1 y 3.4):
- Corre en batch UNA sola vez (cero llamadas en vivo desde la web a millenniumtracker.com).
- Acotado al corte 2026-11-01 (rango 2026-10-19 -> 2026-11-01, 14 días).
- Descarta `address` y nunca expone coordenadas textuales ni mapas globales de flota.
- Filtra saltos `gps_spike` (> 2.5 km entre puntos consecutivos) y marca `unido_tras_silencio: true`
  cuando existe un silencio GPS > 3 horas entre segmentos consecutivos (sin unirlos).
- Guarda `trayectos_historicos.json` en `/home/data/serving/` (o `data/serving/`) y con `--upload-azure`
  lo sube al contenedor privado `serving/` de Azure Blob Storage.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import logging
import math
import os
import sys
import threading
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from ingesta.fetch_gps import (
    DEFAULT_API_BASE,
    LIMA_TZ,
    MillenniumApiClient,
    _extract_time_field,
    _norm_message,
    _parse_duration_sec,
    _parse_float,
    _parse_lima_dt,
    _stats_to_dict,
)

SERVING_DIR = Path("/home/data/serving") if Path("/home/data").exists() else (ROOT_DIR / "data" / "serving")
CACHE_DIR = (Path("/home/data/raw") if Path("/home/data").exists() else (ROOT_DIR / "data" / "raw")) / "cache_trayectos"

CUTOFF_START = datetime(2026, 10, 19, 0, 0, 0, tzinfo=LIMA_TZ)
CUTOFF_END = datetime(2026, 11, 1, 23, 59, 59, tzinfo=LIMA_TZ)

MAX_JUMP_KM = 2.5
SILENCE_GAP_HOURS = 3.0
MAX_POINTS_PER_UNIT = 1200

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
logging.getLogger("azure").setLevel(logging.WARNING)
logger = logging.getLogger("gosti.trayectos")


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _valid_peru_coord(lat: Any, lng: Any) -> tuple[float, float] | None:
    la = _parse_float(lat)
    lo = _parse_float(lng)
    if la is None or lo is None:
        return None
    if la == 0.0 and lo == 0.0:
        return None
    if not (-20.0 <= la <= 2.0 and -83.0 <= lo <= -67.0):
        return None
    return (round(la, 5), round(lo, 5))


def _downsample(points: list[list[float]], max_pts: int) -> list[list[float]]:
    if len(points) <= max_pts:
        return points
    step = (len(points) - 1) / (max_pts - 1)
    return [points[int(round(i * step))] for i in range(max_pts)]


def _build_unit_trayecto(
    code: str,
    hist_items: list[dict[str, Any]],
    ev_items: list[dict[str, Any]],
) -> dict[str, Any]:
    raw_segments: list[tuple[datetime, datetime, dict[str, Any]]] = []
    spikes_excluded = 0

    for idx, item in enumerate(hist_items):
        status = str(item.get("status") or "").strip().lower()
        if status not in ("drive", "stop"):
            continue
        positions = item.get("positions") or []

        ts_start = None
        if positions and isinstance(positions[0], dict):
            ts_start = _parse_lima_dt(positions[0].get("t"), assume_utc=False)
        if ts_start is None:
            ts_start = _parse_lima_dt(_extract_time_field(item.get("start")), assume_utc=False)
        if ts_start is None or ts_start < CUTOFF_START or ts_start > CUTOFF_END:
            continue

        ts_end = _parse_lima_dt(_extract_time_field(item.get("end")), assume_utc=False)
        if ts_end is None and positions and isinstance(positions[-1], dict):
            ts_end = _parse_lima_dt(positions[-1].get("t"), assume_utc=False)
        if ts_end is None or ts_end < ts_start:
            ts_end = ts_start

        clean_pts: list[list[float]] = []
        speeds: list[float] = []
        for pos in positions:
            if not isinstance(pos, dict):
                continue
            coord = _valid_peru_coord(pos.get("lat"), pos.get("lng"))
            if coord is None:
                continue
            if clean_pts:
                dist = _haversine_km(clean_pts[-1][0], clean_pts[-1][1], coord[0], coord[1])
                if dist > MAX_JUMP_KM:
                    spikes_excluded += 1
                    continue
                if dist < 0.015:
                    continue
            clean_pts.append([coord[0], coord[1]])
            spd = _parse_float(pos.get("s"))
            if spd is not None and spd > 0:
                speeds.append(spd)

        if not clean_pts:
            # Fallback al punto de inicio del tramo si no hubo positions
            start_block = item.get("start") if isinstance(item.get("start"), dict) else {}
            coords_block = start_block.get("coordinates") if isinstance(start_block.get("coordinates"), dict) else {}
            c0 = _valid_peru_coord(coords_block.get("lat"), coords_block.get("lng"))
            if c0:
                clean_pts.append([c0[0], c0[1]])

        if not clean_pts:
            continue

        stats = _stats_to_dict(item.get("stats"))
        dist_km = _parse_float(stats.get("distance") or item.get("distance"))
        dur_sec = _parse_duration_sec(
            stats.get("duration") or stats.get("duration_seconds") or item.get("duration_seconds")
        )
        if dur_sec is None:
            dur_sec = max(0.0, (ts_end - ts_start).total_seconds())

        if status == "stop":
            pts_final = [clean_pts[0]]
        else:
            pts_final = _downsample(clean_pts, 30)

        seg_obj = {
            "id": f"SEG-{idx + 1}",
            "fecha": ts_start.date().isoformat(),
            "hora_inicio": ts_start.strftime("%H:%M"),
            "hora_fin": ts_end.strftime("%H:%M"),
            "tipo": status,
            "distancia_km": round(dist_km, 2) if dist_km is not None else (0.0 if status == "stop" else None),
            "duracion_min": int(round(dur_sec / 60.0)),
            "velocidad_prom_kmh": round(sum(speeds) / len(speeds), 1) if speeds else (0.0 if status == "stop" else None),
            "unido_tras_silencio": False,
            "puntos": pts_final,
        }
        raw_segments.append((ts_start, ts_end, seg_obj))

    raw_segments.sort(key=lambda x: x[0])

    # Marcar tramos separados por silencios GPS > 3h y acotar puntos totales por unidad
    segmentos: list[dict[str, Any]] = []
    prev_end: datetime | None = None
    total_pts = 0
    for ts_start, ts_end, seg in raw_segments:
        if prev_end is not None and (ts_start - prev_end).total_seconds() > SILENCE_GAP_HOURS * 3600:
            seg["unido_tras_silencio"] = True
        prev_end = max(prev_end, ts_end) if prev_end else ts_end
        segmentos.append(seg)
        total_pts += len(seg["puntos"])

    if total_pts > MAX_POINTS_PER_UNIT and segmentos:
        # Priorizamos los segmentos más recientes al corte si excede el tope
        kept: list[dict[str, Any]] = []
        acc = 0
        for seg in reversed(segmentos):
            n = len(seg["puntos"])
            if acc + n > MAX_POINTS_PER_UNIT and kept:
                break
            kept.append(seg)
            acc += n
        segmentos = list(reversed(kept))
        total_pts = acc

    eventos: list[dict[str, Any]] = []
    seen_ev: set[str] = set()
    for ev in ev_items:
        ev_id = str(ev.get("id") or "").strip()
        if ev_id and ev_id in seen_ev:
            continue
        ts_lima = _parse_lima_dt(ev.get("time"), assume_utc=True)
        if ts_lima is None or ts_lima < CUTOFF_START or ts_lima > CUTOFF_END:
            continue
        coord = _valid_peru_coord(ev.get("lat") or ev.get("latitude"), ev.get("lng") or ev.get("longitude"))
        if coord is None:
            continue
        ev_type = str(ev.get("type") or "").strip()
        msg = _norm_message(ev.get("message"))
        etiqueta = msg or ev_type or "Evento"
        if ev_id:
            seen_ev.add(ev_id)
        eventos.append(
            {
                "id": ev_id or f"EVT-{len(eventos) + 1}",
                "timestamp_lima": ts_lima.strftime("%Y-%m-%d %H:%M"),
                "type": ev_type,
                "etiqueta": etiqueta,
                "posicion": [coord[0], coord[1]],
            }
        )
    eventos = eventos[-60:]

    if not segmentos and not eventos:
        return {"disponible": False}

    return {
        "disponible": True,
        "fecha_corte": "2026-11-01",
        "dias_consultados": 14,
        "rango_desde": CUTOFF_START.date().isoformat(),
        "rango_hasta": CUTOFF_END.date().isoformat(),
        "puntos_incluidos": total_pts,
        "max_puntos": MAX_POINTS_PER_UNIT,
        "gps_spike_excluidos": spikes_excluded,
        "nota_privacidad": "Recorrido histórico de uso interno autenticado al corte 2026-11-01, sin direcciones ni coordenadas textuales. Segmentos separados por silencio GPS no se unen.",
        "segmentos": segmentos,
        "eventos": eventos,
    }


def _load_target_contracts(only_top20: bool, azure_serving_container: str) -> list[tuple[str, str]]:
    alertas_path = SERVING_DIR / "alertas_cobranza.json"
    data: dict[str, Any] = {}
    if alertas_path.exists():
        data = json.loads(alertas_path.read_text(encoding="utf-8"))
    else:
        conn = os.getenv("AZURE_STORAGE_CONNECTION_STRING", "").strip()
        if conn:
            from azure.storage.blob import BlobServiceClient

            svc = BlobServiceClient.from_connection_string(conn)
            raw = svc.get_blob_client(azure_serving_container, "alertas_cobranza.json").download_blob().readall()
            data = json.loads(raw.decode("utf-8"))
    if not data:
        raise FileNotFoundError("No se encontró alertas_cobranza.json en serving local ni en Azure Blob.")

    pairs: list[tuple[str, str]] = []
    for item in data.get("items", []):
        if only_top20 and not item.get("en_top_20"):
            continue
        cid = str(item.get("id_contrato") or "").strip()
        unit = str(item.get("codigo_unidad") or "").strip()
        if cid and unit:
            pairs.append((cid, unit))
    return pairs


def main() -> None:
    parser = argparse.ArgumentParser(description="Extractor batch de trayectos históricos (14d) para mapa interno")
    parser.add_argument("--all", action="store_true", help="Descargar para los 492 contratos (por defecto solo Top 20% = 98)")
    parser.add_argument("--limit", type=int, default=None, help="Limitar a N contratos para prueba")
    parser.add_argument("--chunk-days", type=float, default=3.5)
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--pause", type=float, default=0.4)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--upload-azure", action="store_true")
    parser.add_argument("--azure-serving-container", type=str, default="serving")
    args = parser.parse_args()

    load_dotenv(ROOT_DIR / ".env")
    api_key = os.getenv("X_API_KEY") or os.getenv("MTK_API_KEY") or os.getenv("MILLENNIUM_API_KEY")
    base_url = os.getenv("API_URL_BASE", DEFAULT_API_BASE)
    if not api_key:
        sys.exit("Error: define X_API_KEY en tu entorno.")

    SERVING_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    pairs = _load_target_contracts(only_top20=not args.all, azure_serving_container=args.azure_serving_container)
    if args.limit:
        pairs = pairs[: args.limit]

    logger.info("Iniciando descarga de trayectos (14d: %s -> %s) para %d contratos", CUTOFF_START.date(), CUTOFF_END.date(), len(pairs))

    results: dict[str, dict[str, Any]] = {}
    pending: list[tuple[str, str]] = []
    for cid, unit in pairs:
        cf = CACHE_DIR / f"{unit}.json"
        if cf.exists() and not args.force:
            results[cid] = json.loads(cf.read_text(encoding="utf-8"))
        else:
            pending.append((cid, unit))

    done = len(pairs) - len(pending)
    if done > 0:
        logger.info("Cargados %d trayectos desde caché; pendientes: %d", done, len(pending))

    thread_local = threading.local()

    def _get_client() -> MillenniumApiClient:
        if not hasattr(thread_local, "client"):
            thread_local.client = MillenniumApiClient(base_url=base_url, api_key=api_key, pause_sec=args.pause)
        return thread_local.client

    def _process(pair: tuple[str, str]) -> tuple[str, str, dict[str, Any]]:
        cid, unit = pair
        client = _get_client()
        status, hist, evs, _, _ = client.fetch_window(unit, CUTOFF_START, CUTOFF_END, max_chunk_days=args.chunk_days)
        trayecto = _build_unit_trayecto(unit, hist, evs) if status == 200 else {"disponible": False}
        (CACHE_DIR / f"{unit}.json").write_text(json.dumps(trayecto, ensure_ascii=False), encoding="utf-8")
        return cid, unit, trayecto

    if pending:
        with ThreadPoolExecutor(max_workers=max(1, min(8, args.workers))) as pool:
            futs = [pool.submit(_process, p) for p in pending]
            for fut in as_completed(futs):
                cid, unit, tray = fut.result()
                results[cid] = tray
                done += 1
                if done <= 5 or done % 10 == 0 or done == len(pairs):
                    logger.info(
                        "Trayectos: %d/%d | %s (%s) disponible=%s segs=%d",
                        done,
                        len(pairs),
                        cid,
                        unit,
                        tray.get("disponible"),
                        len(tray.get("segmentos") or []),
                    )

    out_path = SERVING_DIR / "trayectos_historicos.json"
    payload = {
        "schema_version": "1.5",
        "fecha_corte": "2026-11-01",
        "total_contratos": len(results),
        "by_contrato": results,
    }
    out_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    logger.info("Guardado %s (%d bytes)", out_path, out_path.stat().st_size)

    if args.upload_azure:
        conn = os.getenv("AZURE_STORAGE_CONNECTION_STRING", "").strip()
        if not conn:
            raise RuntimeError("Falta AZURE_STORAGE_CONNECTION_STRING para --upload-azure")
        from azure.storage.blob import BlobServiceClient

        svc = BlobServiceClient.from_connection_string(conn)
        svc.get_blob_client(args.azure_serving_container, out_path.name).upload_blob(
            out_path.read_bytes(), overwrite=True
        )
        logger.info("Subido a Azure Blob privado: %s/%s", args.azure_serving_container, out_path.name)


if __name__ == "__main__":
    main()
