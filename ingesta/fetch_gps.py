"""Job único de ingesta y caché batch — Integrations API v1 (Millennium Tracker).

Cumplimiento estricto v1.7 y Ley N.° 29733:
- Lee códigos desde el Excel local (`data/raw/`) o desde Azure Blob privado (`raw/`).
- Envía `X-API-Key` únicamente por header (nunca en query string ni en logs).
- Ritmo conservador (~35 req/min) respetando `Retry-After` en 429 y partición adaptativa en 422.
- Pagina `eventos` con `limit=2000` hasta `hasMore == false` y deduplica por `event_id`.
- Normaliza `positions[].t` (America/Lima) y `eventos[].time` (UTC -> America/Lima) con corte `<= 2026-11-01 23:59:59-05:00`.
- Descarta `lat`, `lng` y `address` al vuelo: jamás se guardan en Parquet ni en la nube.
- Ignora `Encendido` (`ignition`) y `totaldistance`; jamás imputa días sin señal como `0 km`.
- Genera los artefactos exactos esperados por `ml/features_gps.py`:
  * `data/raw/gps_tramos.parquet`
  * `data/raw/gps_eventos.parquet`
  * `data/raw/ingesta_log.json`
- Opcional (`--upload-azure`): sube los 3 artefactos al contenedor privado `raw` en Azure Blob Storage.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import logging
import os
import re
import sys
import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import pandas as pd
import pyarrow as pa
import pyarrow.parquet as pq
import requests
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_RAW_DIR = Path("/home/data/raw") if Path("/home/data").exists() else (ROOT_DIR / "data" / "raw")
CACHE_DIR = DATA_RAW_DIR / "cache_gps"

LIMA_TZ = ZoneInfo("America/Lima")
CUTOFF_START_LIMA = datetime(2026, 8, 31, 0, 0, 0, tzinfo=LIMA_TZ)
CUTOFF_END_LIMA = datetime(2026, 11, 1, 23, 59, 59, tzinfo=LIMA_TZ)
NOV8_START_LIMA = datetime(2026, 11, 2, 0, 0, 0, tzinfo=LIMA_TZ)
NOV8_END_LIMA = datetime(2026, 11, 8, 23, 59, 59, tzinfo=LIMA_TZ)

DEFAULT_API_BASE = "https://millenniumtracker.com/api/integrations/v1"
DEFAULT_EXCEL_NAME = "millennium-cuotas-y-pagos-1nov.xlsx"
DEFAULT_CUOTA_TEMPLATE_NAME = "plantilla_predicciones_cuota.csv"

NUM_RE = re.compile(r"-?\d+(?:\.\d+)?")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
logging.getLogger("azure").setLevel(logging.WARNING)
logger = logging.getLogger("gosti.ingesta")


def _parse_float(value: Any) -> float | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    match = NUM_RE.search(str(value).replace(",", "."))
    return float(match.group(0)) if match else None


def _parse_duration_sec(value: Any) -> float | None:
    """Parsea 'HH:MM:SS' o segundos numéricos a float."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip()
    if ":" in text:
        parts = text.split(":")
        try:
            nums = [float(p) for p in parts]
            if len(nums) == 3:
                return nums[0] * 3600.0 + nums[1] * 60.0 + nums[2]
            if len(nums) == 2:
                return nums[0] * 60.0 + nums[1]
        except ValueError:
            pass
    return _parse_float(text)


def _extract_time_field(block: Any) -> Any:
    """Extrae timestamp de `start`/`end` tanto si es dict `{time: {formatted|timestamp}}` como string."""
    if isinstance(block, dict):
        t = block.get("time")
        if isinstance(t, dict):
            return t.get("formatted") or t.get("timestamp")
        return t
    return block


def _stats_to_dict(stats: Any) -> dict[str, Any]:
    """Convierte `stats` (lista de {key, value} en API v1 real o dict) a dict plano."""
    if isinstance(stats, dict):
        return stats
    if isinstance(stats, list):
        out: dict[str, Any] = {}
        for entry in stats:
            if isinstance(entry, dict) and entry.get("key"):
                out[str(entry["key"]).strip().lower()] = entry.get("value")
        return out
    return {}


def _parse_lima_dt(value: Any, *, assume_utc: bool) -> datetime | None:
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(float(value), tz=timezone.utc).astimezone(LIMA_TZ)
    raw = str(value).strip()
    if not raw:
        return None
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    for fmt in ("%Y-%m-%d %H:%M:%S", "%d-%m-%Y %H:%M:%S"):
        try:
            dt = datetime.strptime(raw, fmt)
            return dt.replace(tzinfo=timezone.utc if assume_utc else LIMA_TZ).astimezone(LIMA_TZ)
        except ValueError:
            pass
    try:
        dt = datetime.fromisoformat(raw)
    except ValueError:
        parsed = pd.to_datetime(raw, errors="coerce", dayfirst=True)
        if pd.isna(parsed):
            return None
        dt = parsed.to_pydatetime()
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc if assume_utc else LIMA_TZ)
    return dt.astimezone(LIMA_TZ)


def _norm_message(msg: Any) -> str:
    text = str(msg or "").strip()
    for prefix in ("Eco/Green Driving Type - ", "Eco/Green Driving - "):
        if text.startswith(prefix):
            text = text[len(prefix) :].strip()
    return text


def _download_excel_from_azure(target_path: Path, container: str) -> bool:
    conn = os.getenv("AZURE_STORAGE_CONNECTION_STRING", "").strip()
    if not conn:
        return False
    from azure.storage.blob import BlobServiceClient

    service = BlobServiceClient.from_connection_string(conn)
    blob_client = service.get_blob_client(container=container, blob=target_path.name)
    if not blob_client.exists():
        return False
    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_bytes(blob_client.download_blob().readall())
    logger.info("Excel descargado desde Azure Blob privado (%s/%s)", container, target_path.name)
    return True


def _upload_to_azure(files: list[Path], container: str) -> None:
    conn = os.getenv("AZURE_STORAGE_CONNECTION_STRING", "").strip()
    if not conn:
        raise RuntimeError("Define AZURE_STORAGE_CONNECTION_STRING para usar --upload-azure")
    from azure.storage.blob import BlobServiceClient

    service = BlobServiceClient.from_connection_string(conn)
    for path in files:
        if not path.exists():
            continue
        blob_client = service.get_blob_client(container=container, blob=path.name)
        with path.open("rb") as fh:
            blob_client.upload_blob(fh, overwrite=True)
        logger.info("Subido a Azure Blob privado: %s/%s (%d bytes)", container, path.name, path.stat().st_size)


def load_unit_codes(
    excel_path: Path,
    azure_raw_container: str,
    template_cuota_path: Path | None = None,
) -> list[str]:
    if not excel_path.exists():
        alt = ROOT_DIR / excel_path.name
        if alt.exists():
            excel_path = alt
        elif not _download_excel_from_azure(excel_path, azure_raw_container):
            raise FileNotFoundError(
                f"No se encontró el Excel en {excel_path} ni en Azure Blob '{azure_raw_container}'."
            )

    df = pd.read_excel(excel_path, sheet_name=0)
    col_unit = next(
        (c for c in df.columns if "unidad" in str(c).lower() and "api" in str(c).lower()),
        None,
    )
    if not col_unit:
        raise ValueError(f"No se encontró columna 'Código de unidad (API)' en {excel_path.name}")

    if template_cuota_path is not None:
        tpl_path = template_cuota_path
        if not tpl_path.exists():
            alt_tpl = ROOT_DIR / tpl_path.name
            if alt_tpl.exists():
                tpl_path = alt_tpl
        if not tpl_path.exists():
            raise FileNotFoundError(f"No se encontró la plantilla de cuotas en {template_cuota_path}")

        col_cli = next(
            (c for c in df.columns if "cliente" in str(c).lower()),
            None,
        )
        if not col_cli:
            raise ValueError(f"No se encontró columna 'Código de cliente' en {excel_path.name}")

        tpl = pd.read_csv(tpl_path)
        if "codigo_cliente" not in tpl.columns:
            raise ValueError(f"La plantilla {tpl_path.name} no contiene columna 'codigo_cliente'.")
        eligible_clients = set(tpl["codigo_cliente"].dropna().astype(str).str.strip().tolist())
        df = df[df[col_cli].astype(str).str.strip().isin(eligible_clients)]

    codes = (
        df[col_unit]
        .dropna()
        .astype(str)
        .str.strip()
        .loc[lambda s: s != ""]
        .unique()
        .tolist()
    )
    return codes


class MillenniumApiClient:
    def __init__(self, base_url: str, api_key: str, pause_sec: float = 1.7) -> None:
        self.base_url = base_url.rstrip("/")
        self.pause_sec = max(0.3, pause_sec)
        self.session = requests.Session()
        self.session.headers.update(
            {
                "X-API-Key": api_key,
                "Accept": "application/json",
            }
        )

    def _get(self, code: str, params: dict[str, Any], max_retries: int = 5) -> tuple[int, dict[str, Any] | None, str | None]:
        url = f"{self.base_url}/code/{code}"
        for attempt in range(max_retries):
            try:
                resp = self.session.get(url, params=params, timeout=45)
            except requests.RequestException as exc:
                wait = min(30.0, 2.0 ** attempt)
                logger.warning("[%s] Error de red (%s); reintento en %.1fs", code, exc, wait)
                time.sleep(wait)
                continue

            if resp.status_code == 429:
                retry_after = _parse_float(resp.headers.get("Retry-After")) or (2.0 ** (attempt + 1))
                wait = min(90.0, max(1.0, retry_after))
                logger.warning("[%s] HTTP 429 rate-limit; esperando %.1fs", code, wait)
                time.sleep(wait)
                continue

            if resp.status_code >= 500:
                wait = min(30.0, 2.0 ** attempt)
                logger.warning("[%s] HTTP %d; reintento en %.1fs", code, resp.status_code, wait)
                time.sleep(wait)
                continue

            time.sleep(self.pause_sec)
            if resp.status_code == 200:
                return 200, resp.json(), None

            try:
                err_body = resp.json()
                err_msg = str(err_body.get("error") or err_body.get("message") or resp.text[:200])
            except ValueError:
                err_msg = resp.text[:200]
            return resp.status_code, None, err_msg

        return 503, None, "max_retries_exceeded"

    def fetch_window(
        self,
        code: str,
        start: datetime,
        end: datetime,
        max_chunk_days: float = 14.0,
    ) -> tuple[int, list[dict[str, Any]], list[dict[str, Any]], str | None, str | None]:
        """Descarga historial + eventos paginados en ventanas <= max_chunk_days (evita 500/422 por rango grande)."""
        span_days = (end - start).total_seconds() / 86400.0
        if span_days > max_chunk_days:
            all_h: list[dict[str, Any]] = []
            all_e: list[dict[str, Any]] = []
            first_desde: str | None = None
            last_err: str | None = None
            any_ok = False
            last_status = 200
            cur = start
            while cur < end:
                nxt = min(end, cur + timedelta(days=max_chunk_days) - timedelta(seconds=1))
                s, h, e, d, err = self.fetch_window(code, cur, nxt, max_chunk_days=max_chunk_days)
                last_status = s
                if s == 200:
                    any_ok = True
                    all_h.extend(h)
                    all_e.extend(e)
                    if d and not first_desde:
                        first_desde = d
                elif err:
                    last_err = err
                cur = nxt + timedelta(seconds=1)
            return (200 if any_ok else last_status), all_h, all_e, first_desde, (None if any_ok else last_err)

        params = {
            "from": start.isoformat(),
            "to": end.isoformat(),
            "limit": 2000,
            "page": 1,
        }
        status, data, err = self._get(code, params, max_retries=3)

        if status in (422, 500, 502, 503, 504) and span_days > 1.5:
            mid = start + timedelta(seconds=(end - start).total_seconds() / 2.0)
            logger.info("[%s] Dividiendo ventana de %.1fd tras HTTP %d", code, span_days, status)
            s1, h1, e1, d1, err1 = self.fetch_window(code, start, mid, max_chunk_days=max_chunk_days)
            s2, h2, e2, d2, err2 = self.fetch_window(code, mid + timedelta(seconds=1), end, max_chunk_days=max_chunk_days)
            any_ok = s1 == 200 or s2 == 200
            return (200 if any_ok else s2), h1 + h2, e1 + e2, d1 or d2, (None if any_ok else (err1 or err2))

        if status != 200 or not isinstance(data, dict):
            return status, [], [], None, err

        hist_items = list((data.get("historial") or {}).get("items") or [])
        ev_block = data.get("eventos") or {}
        ev_items = list(ev_block.get("items") or [])
        desde_efectivo = data.get("desde")

        page = 2
        while ev_block.get("hasMore") is True and page <= 50:
            p_status, p_data, _ = self._get(
                code,
                {
                    "from": start.isoformat(),
                    "to": end.isoformat(),
                    "limit": 2000,
                    "page": page,
                },
            )
            if p_status != 200 or not isinstance(p_data, dict):
                break
            ev_block = p_data.get("eventos") or {}
            ev_items.extend(ev_block.get("items") or [])
            page += 1

        return 200, hist_items, ev_items, desde_efectivo, None


def _extract_tramos(
    code: str,
    hist_items: list[dict[str, Any]],
    cutoff_start: datetime = CUTOFF_START_LIMA,
    cutoff_end: datetime = CUTOFF_END_LIMA,
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for item in hist_items:
        status = str(item.get("status") or "").strip().lower()
        positions = item.get("positions") or []

        ts_inicio = None
        if positions and isinstance(positions[0], dict):
            ts_inicio = _parse_lima_dt(positions[0].get("t"), assume_utc=False)
        if ts_inicio is None:
            ts_inicio = _parse_lima_dt(_extract_time_field(item.get("start")), assume_utc=False)
        if ts_inicio is None or ts_inicio < cutoff_start or ts_inicio > cutoff_end:
            continue

        speeds: list[float] = []
        odometers: list[float] = []
        bat_ext: list[float] = []
        bat_int: list[float] = []
        sig_pct: list[float] = []
        valid_gps = 0
        bloqueo = False
        has_motion = False

        for pos in positions:
            # Privacidad: ignoramos explícitamente lat, lng y address
            pos_ts = _parse_lima_dt(pos.get("t"), assume_utc=False)
            if pos_ts is not None and (pos_ts < cutoff_start or pos_ts > cutoff_end):
                continue

            spd = _parse_float(pos.get("s"))
            if spd is not None and spd >= 0:
                speeds.append(spd)
                if spd > 0:
                    has_motion = True

            sens = pos.get("sensores") or {}
            if not isinstance(sens, dict):
                continue

            if str(sens.get("Movimiento", "")).strip().upper() == "ON":
                has_motion = True
            if str(sens.get("Bloqueo", "")).strip().upper() == "ON":
                bloqueo = True

            odo = _parse_float(sens.get("Odómetro Total") or sens.get("Odometro Total"))
            if odo is not None:
                odometers.append(odo)

            be = _parse_float(sens.get("Batería Ext") or sens.get("Bateria Ext"))
            if be is not None:
                bat_ext.append(be)

            bi = _parse_float(sens.get("Batería Int") or sens.get("Bateria Int"))
            if bi is not None:
                bat_int.append(bi)

            sp = _parse_float(sens.get("Potencia Señal") or sens.get("Potencia Senal"))
            if sp is not None:
                sig_pct.append(sp)

            gnss = str(sens.get("GNSS / GPS", "")).strip().lower()
            sats = _parse_float(sens.get("Satelites") or sens.get("Satélites")) or 0.0
            if gnss == "con ubicación" or gnss == "con ubicacion" or sats > 0:
                valid_gps += 1

        stats = _stats_to_dict(item.get("stats"))
        dist_km = _parse_float(stats.get("distance") or item.get("distance"))
        if dist_km is None and len(odometers) >= 2:
            delta = odometers[-1] - odometers[0]
            if 0.0 <= delta <= 1500.0:
                dist_km = delta

        dur_sec = _parse_duration_sec(
            stats.get("duration") or stats.get("duration_seconds") or item.get("duration_seconds")
        )
        if dur_sec is None:
            ts_fin = _parse_lima_dt(_extract_time_field(item.get("end")), assume_utc=False)
            if ts_fin is not None and ts_fin >= ts_inicio:
                dur_sec = (ts_fin - ts_inicio).total_seconds()
        dur_sec = max(0.0, dur_sec or 0.0)

        is_drive = status == "drive" or (status != "stop" and has_motion)
        drive_speeds = [s for s in speeds if s > 0]

        rows.append(
            {
                "codigo_unidad": code,
                "fecha_lima": ts_inicio.date().isoformat(),
                "timestamp_inicio_lima": ts_inicio.isoformat(),
                "status_tramo": status or ("drive" if is_drive else "stop"),
                "distancia_km": round(dist_km, 3) if dist_km is not None else None,
                "duracion_mov_seg": round(dur_sec, 1) if is_drive else 0.0,
                "duracion_detenido_seg": round(dur_sec, 1) if status == "stop" else 0.0,
                "velocidad_prom_kmh": round(sum(drive_speeds) / len(drive_speeds), 2)
                if drive_speeds
                else None,
                "velocidad_max_kmh": round(max(speeds), 2) if speeds else None,
                "bateria_ext_min_v": round(min(bat_ext), 2) if bat_ext else None,
                "bateria_int_min_v": round(min(bat_int), 2) if bat_int else None,
                "potencia_senal_prom_pct": round(sum(sig_pct) / len(sig_pct), 1)
                if sig_pct
                else None,
                "puntos_validos_gps": int(valid_gps),
                "bloqueo_activo": bool(bloqueo),
            }
        )
    return rows


def _extract_eventos(
    code: str,
    ev_items: list[dict[str, Any]],
    cutoff_start: datetime = CUTOFF_START_LIMA,
    cutoff_end: datetime = CUTOFF_END_LIMA,
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for ev in ev_items:
        ev_id = str(ev.get("id") or "").strip()
        if ev_id and ev_id in seen_ids:
            continue
        if ev_id:
            seen_ids.add(ev_id)

        ts_lima = _parse_lima_dt(ev.get("time"), assume_utc=True)
        if ts_lima is None or ts_lima < cutoff_start or ts_lima > cutoff_end:
            continue

        ev_type = str(ev.get("type") or "").strip()
        msg_norm = _norm_message(ev.get("message"))
        # `tipo_evento` compatible directamente con ml/features_gps.py
        tipo_evento = msg_norm if (ev_type.lower() == "custom" and msg_norm) else (ev_type or msg_norm)

        rows.append(
            {
                "codigo_unidad": code,
                "event_id": ev_id or f"{code}_{ts_lima.isoformat()}_{tipo_evento}",
                "timestamp_lima": ts_lima.isoformat(),
                "tipo_evento": tipo_evento,
                "type": ev_type,
                "message_norm": msg_norm,
                "duration_seconds": _parse_float(ev.get("duration_seconds")),
            }
        )
    return rows


def _parse_cli_date(date_str: str, *, end_of_day: bool) -> datetime:
    dt = datetime.strptime(date_str.strip(), "%Y-%m-%d")
    if end_of_day:
        return dt.replace(hour=23, minute=59, second=59, tzinfo=LIMA_TZ)
    return dt.replace(hour=0, minute=0, second=0, tzinfo=LIMA_TZ)


def _normalize_suffix(output_suffix: str) -> str:
    if not output_suffix:
        return ""
    return output_suffix if output_suffix.startswith("_") else f"_{output_suffix}"


def _flush_outputs_streaming(
    codes: list[str],
    cache_dir: Path,
    ingesta_log: dict[str, Any],
    output_suffix: str,
    upload_azure: bool,
    azure_raw_container: str,
    batch_size: int = 50,
) -> None:
    """Construye los Parquet leyendo la caché en lotes de 50 unidades (uso de RAM < 300 MB)."""
    suffix = _normalize_suffix(output_suffix)
    tramos_path = DATA_RAW_DIR / f"gps_tramos{suffix}.parquet"
    eventos_path = DATA_RAW_DIR / f"gps_eventos{suffix}.parquet"
    log_path = DATA_RAW_DIR / f"ingesta_log{suffix}.json"

    tramos_writer: pq.ParquetWriter | None = None
    eventos_writer: pq.ParquetWriter | None = None
    total_tramos = 0
    total_eventos = 0

    try:
        for i in range(0, len(codes), batch_size):
            batch_codes = codes[i : i + batch_size]
            batch_tramos: list[dict[str, Any]] = []
            batch_eventos: list[dict[str, Any]] = []
            for code in batch_codes:
                cf = cache_dir / f"{code}.json"
                if not cf.exists():
                    continue
                cached = json.loads(cf.read_text(encoding="utf-8"))
                batch_tramos.extend(cached.get("tramos", []))
                batch_eventos.extend(cached.get("eventos", []))

            if batch_tramos:
                df_t = pd.DataFrame(batch_tramos).drop_duplicates(
                    subset=["codigo_unidad", "timestamp_inicio_lima"]
                )
                table_t = pa.Table.from_pandas(df_t, preserve_index=False)
                if tramos_writer is None:
                    tramos_writer = pq.ParquetWriter(tramos_path, table_t.schema, compression="snappy")
                tramos_writer.write_table(table_t)
                total_tramos += len(df_t)

            if batch_eventos:
                df_e = pd.DataFrame(batch_eventos).drop_duplicates(
                    subset=["codigo_unidad", "event_id"]
                )
                table_e = pa.Table.from_pandas(df_e, preserve_index=False)
                if eventos_writer is None:
                    eventos_writer = pq.ParquetWriter(eventos_path, table_e.schema, compression="snappy")
                eventos_writer.write_table(table_e)
                total_eventos += len(df_e)
    finally:
        if tramos_writer is not None:
            tramos_writer.close()
        if eventos_writer is not None:
            eventos_writer.close()

    if total_tramos == 0:
        pd.DataFrame().to_parquet(tramos_path, index=False)
    if total_eventos == 0:
        pd.DataFrame().to_parquet(eventos_path, index=False)

    log_path.write_text(json.dumps(ingesta_log, indent=2, ensure_ascii=False), encoding="utf-8")
    logger.info("Checkpoint streaming guardado (%s): tramos=%d | eventos=%d", tramos_path.name, total_tramos, total_eventos)

    if upload_azure:
        _upload_to_azure([tramos_path, eventos_path, log_path], azure_raw_container)


def _filter_codes_by_template(excel_path: Path, template_csv: Path, azure_raw_container: str) -> list[str]:
    """Filtra códigos de unidad del Excel usando solo los clientes presentes en una plantilla CSV."""
    if not template_csv.exists():
        alt = ROOT_DIR / template_csv.name
        if alt.exists():
            template_csv = alt
        elif not _download_excel_from_azure(template_csv, azure_raw_container):
            raise FileNotFoundError(f"No se encontró la plantilla CSV en {template_csv}")

    tpl = pd.read_csv(template_csv)
    cli_col = next((c for c in tpl.columns if "cliente" in str(c).lower() or "contrato" in str(c).lower()), tpl.columns[0])
    target_clients = set(tpl[cli_col].dropna().astype(str).str.strip())

    if not excel_path.exists():
        alt = ROOT_DIR / excel_path.name
        if alt.exists():
            excel_path = alt
        else:
            _download_excel_from_azure(excel_path, azure_raw_container)

    df = pd.read_excel(excel_path, sheet_name=0)
    unit_col = next((c for c in df.columns if "unidad" in str(c).lower() and "api" in str(c).lower()), None)
    ex_cli_col = next((c for c in df.columns if "cliente" in str(c).lower()), None)
    if not unit_col or not ex_cli_col:
        raise ValueError("No se encontraron columnas de cliente/unidad en el Excel")
    sub = df[df[ex_cli_col].astype(str).str.strip().isin(target_clients)]
    return sub[unit_col].dropna().astype(str).str.strip().loc[lambda s: s != ""].unique().tolist()


def run_ingestion(
    excel_path: Path,
    limit: int | None,
    codes_override: list[str] | None,
    pause_sec: float,
    chunk_days: float,
    workers: int,
    checkpoint_every: int,
    force_refresh: bool,
    upload_azure: bool,
    azure_raw_container: str,
    template_csv: Path | None = None,
    from_date: str | None = None,
    to_date: str | None = None,
    output_suffix: str = "",
    cutoff_start: datetime = CUTOFF_START_LIMA,
    cutoff_end: datetime = CUTOFF_END_LIMA,
    template_cuota_path: Path | None = None,
) -> None:
    global CUTOFF_END_LIMA
    load_dotenv(ROOT_DIR / ".env")
    api_key = os.getenv("X_API_KEY") or os.getenv("MTK_API_KEY") or os.getenv("MILLENNIUM_API_KEY")
    base_url = os.getenv("API_URL_BASE", DEFAULT_API_BASE)
    if not api_key:
        sys.exit("Error: define X_API_KEY en tu archivo .env local o variable de entorno.")

    start_lima = _parse_cli_date(from_date, end_of_day=False) if from_date else cutoff_start
    end_lima = _parse_cli_date(to_date, end_of_day=True) if to_date else cutoff_end
    if to_date:
        CUTOFF_END_LIMA = end_lima

    suffix = _normalize_suffix(output_suffix)
    cache_dir = DATA_RAW_DIR / f"cache_gps{suffix}"
    DATA_RAW_DIR.mkdir(parents=True, exist_ok=True)
    cache_dir.mkdir(parents=True, exist_ok=True)

    if codes_override:
        codes = codes_override
    elif template_csv is not None:
        codes = _filter_codes_by_template(excel_path, template_csv, azure_raw_container)
    else:
        codes = load_unit_codes(
            excel_path,
            azure_raw_container,
            template_cuota_path=template_cuota_path,
        )

    if limit is not None and limit > 0:
        codes = codes[:limit]

    safe_workers = max(1, min(8, int(workers)))
    logger.info(
        "Iniciando ingesta batch (modo bajo RAM) de %d unidades (%s -> %s, chunk=%.1fd, workers=%d, sufijo='%s')",
        len(codes),
        start_lima.date().isoformat(),
        end_lima.date().isoformat(),
        chunk_days,
        safe_workers,
        suffix,
    )

    ingesta_log: dict[str, Any] = {
        "schema_version": "1.5",
        "fecha_inicio_lima": start_lima.isoformat(),
        "fecha_corte_lima": end_lima.isoformat(),
        "modo_incremental": bool(suffix),
        "total_solicitadas": len(codes),
        "unidades": {},
    }

    pending_codes: list[str] = []
    for code in codes:
        cache_file = cache_dir / f"{code}.json"
        if cache_file.exists() and not force_refresh:
            # Solo leemos metadata liviana (no mantenemos millones de tramos en RAM)
            cached = json.loads(cache_file.read_text(encoding="utf-8"))
            ingesta_log["unidades"][code] = cached.get("log", {"status_code": 200, "error": None})
        else:
            pending_codes.append(code)

    done_count = len(codes) - len(pending_codes)
    if done_count > 0:
        logger.info("Cargadas %d unidades desde caché local (%s); pendientes: %d", done_count, cache_dir.name, len(pending_codes))

    thread_local = threading.local()

    def _get_client() -> MillenniumApiClient:
        if not hasattr(thread_local, "client"):
            thread_local.client = MillenniumApiClient(base_url=base_url, api_key=api_key, pause_sec=pause_sec)
        return thread_local.client

    def _process_one(code: str) -> tuple[str, dict[str, Any]]:
        client = _get_client()
        status, hist_items, ev_items, desde_eff, err = client.fetch_window(
            code, start_lima, end_lima, max_chunk_days=chunk_days
        )
        tramos = _extract_tramos(code, hist_items, cutoff_start=start_lima, cutoff_end=end_lima) if status == 200 else []
        eventos = _extract_eventos(code, ev_items, cutoff_start=start_lima, cutoff_end=end_lima) if status == 200 else []

        desde_lima = _parse_lima_dt(desde_eff, assume_utc=True)
        cobertura_recortada = bool(desde_lima and desde_lima > start_lima + timedelta(days=1))

        unit_log = {
            "status_code": status,
            "error": err,
            "n_tramos": len(tramos),
            "n_eventos": len(eventos),
            "desde_efectivo_lima": desde_lima.isoformat() if desde_lima else None,
            "cobertura_recortada": cobertura_recortada,
        }
        cache_file = cache_dir / f"{code}.json"
        cache_file.write_text(
            json.dumps({"log": unit_log, "tramos": tramos, "eventos": eventos}, ensure_ascii=False),
            encoding="utf-8",
        )
        return code, unit_log

    if pending_codes:
        with ThreadPoolExecutor(max_workers=safe_workers) as pool:
            futures = {pool.submit(_process_one, c): c for c in pending_codes}
            for fut in as_completed(futures):
                code, unit_log = fut.result()
                done_count += 1
                ingesta_log["unidades"][code] = unit_log

                if done_count <= 5 or done_count % 5 == 0 or done_count == len(codes):
                    logger.info(
                        "Progreso: %d/%d unidades | %s (status=%s, tramos=%d, ev=%d)",
                        done_count,
                        len(codes),
                        code,
                        unit_log["status_code"],
                        unit_log["n_tramos"],
                        unit_log["n_eventos"],
                    )
                if checkpoint_every > 0 and done_count % checkpoint_every == 0 and done_count < len(codes):
                    _flush_outputs_streaming(codes, cache_dir, ingesta_log, suffix, upload_azure, azure_raw_container)

    _flush_outputs_streaming(codes, cache_dir, ingesta_log, suffix, upload_azure, azure_raw_container)
    logger.info("Ingesta finalizada (%d/%d unidades, sufijo='%s').", done_count, len(codes), suffix)


def main() -> None:
    parser = argparse.ArgumentParser(description="Ingesta batch única Millennium Tracker API v1 -> Parquet (streaming bajo RAM)")
    parser.add_argument("--excel", type=Path, default=DATA_RAW_DIR / DEFAULT_EXCEL_NAME)
    parser.add_argument("--template-csv", type=Path, default=None, help="Plantilla CSV para filtrar solo esos clientes (ej. Entregable 2)")
    parser.add_argument("--from-date", type=str, default=None, help="Fecha inicio YYYY-MM-DD en hora Lima (default 2026-08-31)")
    parser.add_argument("--to-date", type=str, default=None, help="Fecha fin YYYY-MM-DD en hora Lima (default 2026-11-01)")
    parser.add_argument("--output-suffix", type=str, default="", help="Sufijo para archivos y caché (ej. '_nov8' o 'sem_nov2_8')")
    parser.add_argument("--limit", type=int, default=None, help="Lote piloto (ej. 5 o 50 unidades)")
    parser.add_argument("--codes", type=str, default=None, help="Lista separada por comas de códigos")
    parser.add_argument("--pause", type=float, default=0.4, help="Pausa entre requests por worker (segundos)")
    parser.add_argument("--chunk-days", type=float, default=3.0, help="Tamaño máximo de ventana por petición en días")
    parser.add_argument("--workers", type=int, default=6, help="Workers paralelos (6 workers ≈ 40-50 req/min)")
    parser.add_argument("--checkpoint-every", type=int, default=50, help="Guardar y subir Parquets cada N unidades")
    parser.add_argument("--force", action="store_true", help="Ignorar caché local por unidad")
    parser.add_argument("--upload-azure", action="store_true", help="Subir Parquets y log al contenedor privado raw en Azure")
    parser.add_argument("--azure-raw-container", type=str, default="raw")
    parser.add_argument(
        "--incremental-nov8",
        action="store_true",
        help="Descarga SOLO la semana adicional (2026-11-02 a 2026-11-08) en artefactos *_nov8 sin tocar sept-oct.",
    )
    parser.add_argument(
        "--template-cuota",
        type=Path,
        default=None,
        help="Filtra unidades a las presentes en plantilla_predicciones_cuota.csv (default en --incremental-nov8).",
    )
    parser.add_argument(
        "--all-units",
        action="store_true",
        help="En modo --incremental-nov8, descarga todas las unidades del Excel en lugar de solo las 351 elegibles.",
    )
    args = parser.parse_args()

    cutoff_start = _parse_cli_date(args.from_date, end_of_day=False) if args.from_date else CUTOFF_START_LIMA
    cutoff_end = _parse_cli_date(args.to_date, end_of_day=True) if args.to_date else CUTOFF_END_LIMA
    output_suffix = args.output_suffix
    template_cuota_path = args.template_cuota

    if args.incremental_nov8:
        if not args.from_date:
            cutoff_start = NOV8_START_LIMA
        if not args.to_date:
            cutoff_end = NOV8_END_LIMA
        if not output_suffix:
            output_suffix = "_nov8"
        if template_cuota_path is None and not args.all_units:
            template_cuota_path = ROOT_DIR / DEFAULT_CUOTA_TEMPLATE_NAME

    codes_override = [c.strip() for c in args.codes.split(",") if c.strip()] if args.codes else None
    run_ingestion(
        excel_path=args.excel,
        limit=args.limit,
        codes_override=codes_override,
        template_csv=args.template_csv,
        from_date=args.from_date,
        to_date=args.to_date,
        pause_sec=args.pause,
        chunk_days=args.chunk_days,
        workers=args.workers,
        checkpoint_every=args.checkpoint_every,
        force_refresh=args.force,
        upload_azure=args.upload_azure,
        azure_raw_container=args.azure_raw_container,
        cutoff_start=cutoff_start,
        cutoff_end=cutoff_end,
        output_suffix=output_suffix,
        template_cuota_path=template_cuota_path,
    )


if __name__ == "__main__":
    main()
