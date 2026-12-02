"""Capa de almacenamiento desacoplada para Gosti (Local + Azure Blob Privado + Caché en disco + SQLite/RAM).

- Carga los artefactos precomputados (`alertas_cobranza.json`, `resumen_modelo.json`)
  en memoria una sola vez al arrancar (o bajo recarga autenticada).
- En modo `azure_blob`, descarga desde el contenedor privado `serving` y guarda un espejo
  en caché local persistente del servidor cloud (fallback automático si Blob no responde).
- Construye un índice O(1) por `id_contrato` y mantiene la lista ordenada por riesgo.
- Nunca consulta `millenniumtracker.com` en tiempo de petición.
"""
from __future__ import annotations

import json
import logging
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.backend.config import Settings

logger = logging.getLogger("gosti.storage")

ESTADOS_VALIDOS = frozenset(
    {
        "pendiente",
        "contactado",
        "ticket_tecnico",
        "reestructuracion",
        "devolucion_voluntaria",
        "descartado",
    }
)
SEVERIDADES_VALIDAS = frozenset({"VERDE", "AMBAR", "NARANJA", "ROJO"})


def _infer_nivel_severidad(item: dict[str, Any]) -> str:
    """Deriva nivel_severidad compuesto (Pagos + Telemetría GPS) cuando un JSON no lo incluye."""
    existing = item.get("nivel_severidad")
    if isinstance(existing, str) and existing in SEVERIDADES_VALIDAS:
        return existing
    if item.get("protegido"):
        return "VERDE"

    raw_prob = item.get("probabilidad_atraso")
    prob = float(raw_prob) if raw_prob is not None else 0.0
    pagos = item.get("resumen_pagos") or {}
    pulso = item.get("pulso_operativo") or {}

    is_frag = (pagos.get("cuotas_fraccionadas_30d") or 0) > 0 or (
        pagos.get("pagos_parciales_ultima_cuota") or 0
    ) > 1
    var_km = pulso.get("variacion_km_pct")
    has_caida_25 = var_km is not None and float(var_km) <= -25.0
    has_caida_30 = var_km is not None and float(var_km) <= -30.0
    arquetipo = str(item.get("arquetipo_id") or "")

    if (
        item.get("bloqueo_activo")
        or arquetipo in {"UNIDAD_BLOQUEADA", "ALERTA_EVENTO_CRITICO"}
        or (is_frag and has_caida_25)
        or prob >= 0.80
    ):
        return "ROJO"
    if is_frag or has_caida_30 or prob >= 0.65:
        return "NARANJA"
    if item.get("alerta_invisible_gps") or prob >= 0.35:
        return "AMBAR"
    return "VERDE"


def _read_local_json(directory: Path, filename: str) -> dict[str, Any]:
    path = directory / filename
    if not path.exists():
        logger.warning("Archivo JSON no encontrado en %s", path)
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def _write_cache_json(directory: Path, filename: str, data: dict[str, Any]) -> None:
    if not data:
        return
    try:
        directory.mkdir(parents=True, exist_ok=True)
        (directory / filename).write_text(
            json.dumps(data, ensure_ascii=False),
            encoding="utf-8",
        )
    except Exception as exc:  # pragma: no cover - defensivo ante FS de solo lectura
        logger.warning("No se pudo actualizar caché en disco (%s): %s", filename, exc)


def _read_azure_blob_json(
    connection_string: str,
    container_name: str,
    blob_name: str,
) -> dict[str, Any]:
    if not connection_string:
        raise RuntimeError(
            "AZURE_STORAGE_CONNECTION_STRING no está configurado para MILLENNIUM_DATA_SOURCE=azure_blob"
        )
    try:
        from azure.core.exceptions import ResourceNotFoundError
        from azure.storage.blob import BlobServiceClient
    except ImportError as exc:
        raise RuntimeError(
            "Falta instalar azure-storage-blob para leer desde Azure Blob Storage"
        ) from exc

    service = BlobServiceClient.from_connection_string(connection_string)
    blob_client = service.get_blob_client(container=container_name, blob=blob_name)
    try:
        raw = blob_client.download_blob().readall()
    except ResourceNotFoundError:
        logger.warning("Blob '%s/%s' no encontrado en Azure Storage", container_name, blob_name)
        return {}
    return json.loads(raw.decode("utf-8"))


def _check_azure_raw_inventory(connection_string: str, container_name: str) -> dict[str, bool]:
    """Verifica presencia de artefactos en el contenedor privado `raw` (solo booleanos, sin datos)."""
    expected = {
        "excel_cuotas": "millennium-cuotas-y-pagos-1nov.xlsx",
        "gps_tramos": "gps_tramos.parquet",
        "gps_eventos": "gps_eventos.parquet",
        "ingesta_log": "ingesta_log.json",
    }
    if not connection_string:
        return {k: False for k in expected}
    try:
        from azure.storage.blob import BlobServiceClient

        service = BlobServiceClient.from_connection_string(connection_string)
        container = service.get_container_client(container_name)
        names = {b.name for b in container.list_blobs()}
        return {k: (fname in names) for k, fname in expected.items()}
    except Exception:  # pragma: no cover
        return {k: False for k in expected}


class GestionRepository:
    """Persiste gestiones humanas en SQLite (WAL + caché en RAM) o en RAM como fallback."""

    def __init__(self, db_path: Path | None = None) -> None:
        self._lock = threading.Lock()
        self._cache: dict[str, dict[str, Any]] = {}
        self._db_path: Path | None = None

        if db_path is not None:
            try:
                db_path.parent.mkdir(parents=True, exist_ok=True)
                with sqlite3.connect(db_path, timeout=5.0) as conn:
                    conn.execute("PRAGMA journal_mode=WAL")
                    conn.execute(
                        """CREATE TABLE IF NOT EXISTS gestiones (
                            id_contrato TEXT PRIMARY KEY,
                            estado TEXT NOT NULL,
                            opcion_rescate TEXT,
                            nota TEXT NOT NULL,
                            agente TEXT NOT NULL,
                            updated_at TEXT NOT NULL
                        )"""
                    )
                    rows = conn.execute(
                        "SELECT id_contrato, estado, opcion_rescate, nota, agente, updated_at FROM gestiones"
                    ).fetchall()
                for r in rows:
                    self._cache[r[0]] = {
                        "estado": r[1],
                        "opcion_rescate": r[2],
                        "nota": r[3],
                        "agente": r[4],
                        "updated_at": r[5],
                    }
                self._db_path = db_path
                logger.info("Persistencia de gestiones habilitada en SQLite (WAL): %s", db_path)
            except Exception as exc:  # pragma: no cover - fallback defensivo
                logger.warning("No se pudo inicializar SQLite (%s); usando memoria RAM", exc)

    @property
    def backend_type(self) -> str:
        return "sqlite" if self._db_path is not None else "memory"

    def get_all(self) -> dict[str, dict[str, Any]]:
        with self._lock:
            return dict(self._cache)

    def get(self, id_contrato: str) -> dict[str, Any]:
        with self._lock:
            return self._cache.get(id_contrato, {"estado": "pendiente"})

    def upsert(
        self,
        id_contrato: str,
        estado: str,
        opcion_rescate: str | None,
        nota: str,
        agente: str,
    ) -> dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        record = {
            "estado": estado,
            "opcion_rescate": opcion_rescate,
            "nota": nota,
            "agente": agente,
            "updated_at": now,
        }
        with self._lock:
            if self._db_path is not None:
                with sqlite3.connect(self._db_path, timeout=5.0) as conn:
                    conn.execute(
                        """INSERT OR REPLACE INTO gestiones
                           (id_contrato, estado, opcion_rescate, nota, agente, updated_at)
                           VALUES (?, ?, ?, ?, ?, ?)""",
                        (id_contrato, estado, opcion_rescate, nota, agente, now),
                    )
            self._cache[id_contrato] = record
        return record


class DataStore:
    """Almacén en memoria con índice O(1), caché en disco y recarga thread-safe."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._lock = threading.RLock()
        self.schema_version: str = "1.5"
        self.resumen: dict[str, Any] = {}
        self.alertas: list[dict[str, Any]] = []
        self.alertas_by_id: dict[str, dict[str, Any]] = {}
        self.trayectos_by_id: dict[str, dict[str, Any]] = {}
        self.loaded_at: str | None = None
        self.loaded_from: str = settings.data_source
        self.gestiones = GestionRepository(settings.gestiones_db_path)
        self.reload()

    def reload(self) -> dict[str, Any]:
        loaded_from = self.settings.data_source
        trayectos_raw: dict[str, Any] = {}
        if self.settings.data_source == "azure_blob":
            try:
                resumen = _read_azure_blob_json(
                    self.settings.azure_connection_string,
                    self.settings.azure_blob_container,
                    "resumen_modelo.json",
                )
                alertas_raw = _read_azure_blob_json(
                    self.settings.azure_connection_string,
                    self.settings.azure_blob_container,
                    "alertas_cobranza.json",
                )
                if resumen:
                    _write_cache_json(self.settings.cache_dir, "resumen_modelo.json", resumen)
                if alertas_raw:
                    _write_cache_json(self.settings.cache_dir, "alertas_cobranza.json", alertas_raw)
                try:
                    trayectos_raw = _read_azure_blob_json(
                        self.settings.azure_connection_string,
                        self.settings.azure_blob_container,
                        "trayectos_historicos.json",
                    )
                    if trayectos_raw:
                        _write_cache_json(
                            self.settings.cache_dir,
                            "trayectos_historicos.json",
                            trayectos_raw,
                        )
                except Exception as exc:
                    logger.warning(
                        "Fallo temporal leyendo trayectos_historicos.json en Azure Blob (%s); intentando caché local",
                        exc,
                    )
                    if (self.settings.cache_dir / "trayectos_historicos.json").exists():
                        trayectos_raw = _read_local_json(
                            self.settings.cache_dir, "trayectos_historicos.json"
                        )
            except Exception as exc:
                logger.warning(
                    "Fallo temporal leyendo Azure Blob (%s); usando caché persistente en disco",
                    exc,
                )
                resumen = _read_local_json(self.settings.cache_dir, "resumen_modelo.json")
                alertas_raw = _read_local_json(self.settings.cache_dir, "alertas_cobranza.json")
                if (self.settings.cache_dir / "trayectos_historicos.json").exists():
                    trayectos_raw = _read_local_json(
                        self.settings.cache_dir, "trayectos_historicos.json"
                    )
                loaded_from = "disk_cache_fallback"
        else:
            resumen = _read_local_json(self.settings.data_dir, "resumen_modelo.json")
            alertas_raw = _read_local_json(self.settings.data_dir, "alertas_cobranza.json")
            if (self.settings.data_dir / "trayectos_historicos.json").exists():
                trayectos_raw = _read_local_json(
                    self.settings.data_dir, "trayectos_historicos.json"
                )

        raw_items = alertas_raw.get("items", [])
        if not isinstance(raw_items, list):
            raw_items = []

        raw_trayectos = (
            trayectos_raw.get("by_contrato") if isinstance(trayectos_raw, dict) else None
        )
        if not isinstance(raw_trayectos, dict):
            raw_trayectos = {
                k: v
                for k, v in (trayectos_raw or {}).items()
                if isinstance(v, dict) and "disponible" in v
            }
        trayectos_index = {
            str(k): v for k, v in raw_trayectos.items() if isinstance(v, dict)
        }

        # No sobrescribir datos vivos en RAM si la recarga devolvió vacío
        with self._lock:
            has_existing = bool(self.alertas and self.resumen)
            if has_existing and (not raw_items or not resumen):
                raise RuntimeError(
                    "Recarga abortada: los artefactos nuevos están vacíos; se conservan los datos actuales en memoria."
                )

        sorted_items = sorted(
            raw_items,
            key=lambda x: float(x.get("probabilidad_atraso") or 0.0),
            reverse=True,
        )
        for item in sorted_items:
            if not item.get("nivel_severidad"):
                item["nivel_severidad"] = _infer_nivel_severidad(item)
        index = {
            str(item["id_contrato"]): item
            for item in sorted_items
            if "id_contrato" in item
        }
        schema_version = str(
            alertas_raw.get("schema_version")
            or resumen.get("schema_version")
            or "1.5"
        )

        with self._lock:
            self.resumen = resumen
            self.alertas = sorted_items
            self.alertas_by_id = index
            self.trayectos_by_id = trayectos_index
            self.schema_version = schema_version
            self.loaded_at = datetime.now(timezone.utc).isoformat()
            self.loaded_from = loaded_from

        logger.info(
            "DataStore cargado: source=%s mode=%s contratos=%d trayectos=%d schema=%s",
            loaded_from,
            self.settings.data_mode,
            len(sorted_items),
            len(trayectos_index),
            schema_version,
        )
        return {
            "source": loaded_from,
            "data_mode": self.settings.data_mode,
            "total_contratos": len(sorted_items),
            "total_trayectos": len(trayectos_index),
            "loaded_at": self.loaded_at,
        }

    def get_trayecto(self, id_contrato: str) -> dict[str, Any] | None:
        """Devuelve el trayecto histórico precomputado de una sola unidad (uso bajo demanda)."""
        with self._lock:
            return self.trayectos_by_id.get(id_contrato)

    def status_snapshot(self, *, check_raw: bool = False) -> dict[str, Any]:
        with self._lock:
            return {
                "schema_version": self.schema_version,
                "data_mode": self.settings.data_mode,
                "loaded_from": self.loaded_from,
                "total_contratos": len(self.alertas),
                "total_trayectos": len(self.trayectos_by_id),
                "loaded_at": self.loaded_at,
                "gestiones_backend": self.gestiones.backend_type,
                "azure_raw_inventory": _check_azure_raw_inventory(
                    self.settings.azure_connection_string,
                    self.settings.azure_raw_container,
                )
                if (check_raw and self.settings.azure_connection_string)
                else None,
            }
