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
    """Persiste gestiones humanas en SQLite si hay disco persistente, o en RAM como fallback."""

    def __init__(self, db_path: Path | None = None) -> None:
        self._lock = threading.Lock()
        self._mem: dict[str, dict[str, Any]] = {}
        self._db_path: Path | None = None

        if db_path is not None:
            try:
                db_path.parent.mkdir(parents=True, exist_ok=True)
                with sqlite3.connect(db_path) as conn:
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
                self._db_path = db_path
                logger.info("Persistencia de gestiones habilitada en SQLite: %s", db_path)
            except Exception as exc:  # pragma: no cover - fallback defensivo
                logger.warning("No se pudo inicializar SQLite (%s); usando memoria RAM", exc)

    @property
    def backend_type(self) -> str:
        return "sqlite" if self._db_path is not None else "memory"

    def get_all(self) -> dict[str, dict[str, Any]]:
        if self._db_path is None:
            with self._lock:
                return dict(self._mem)
        with self._lock, sqlite3.connect(self._db_path) as conn:
            rows = conn.execute(
                "SELECT id_contrato, estado, opcion_rescate, nota, agente, updated_at FROM gestiones"
            ).fetchall()
        return {
            r[0]: {
                "estado": r[1],
                "opcion_rescate": r[2],
                "nota": r[3],
                "agente": r[4],
                "updated_at": r[5],
            }
            for r in rows
        }

    def get(self, id_contrato: str) -> dict[str, Any]:
        if self._db_path is None:
            with self._lock:
                return self._mem.get(id_contrato, {"estado": "pendiente"})
        with self._lock, sqlite3.connect(self._db_path) as conn:
            row = conn.execute(
                "SELECT estado, opcion_rescate, nota, agente, updated_at FROM gestiones WHERE id_contrato = ?",
                (id_contrato,),
            ).fetchone()
        if not row:
            return {"estado": "pendiente"}
        return {
            "estado": row[0],
            "opcion_rescate": row[1],
            "nota": row[2],
            "agente": row[3],
            "updated_at": row[4],
        }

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
        if self._db_path is None:
            with self._lock:
                self._mem[id_contrato] = record
            return record

        with self._lock, sqlite3.connect(self._db_path) as conn:
            conn.execute(
                """INSERT OR REPLACE INTO gestiones
                   (id_contrato, estado, opcion_rescate, nota, agente, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (id_contrato, estado, opcion_rescate, nota, agente, now),
            )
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
        self.loaded_at: str | None = None
        self.loaded_from: str = settings.data_source
        self.gestiones = GestionRepository(settings.gestiones_db_path)
        self.reload()

    def reload(self) -> dict[str, Any]:
        loaded_from = self.settings.data_source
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
            except Exception as exc:
                logger.warning(
                    "Fallo temporal leyendo Azure Blob (%s); usando caché persistente en disco",
                    exc,
                )
                resumen = _read_local_json(self.settings.cache_dir, "resumen_modelo.json")
                alertas_raw = _read_local_json(self.settings.cache_dir, "alertas_cobranza.json")
                loaded_from = "disk_cache_fallback"
        else:
            resumen = _read_local_json(self.settings.data_dir, "resumen_modelo.json")
            alertas_raw = _read_local_json(self.settings.data_dir, "alertas_cobranza.json")

        raw_items = alertas_raw.get("items", [])
        if not isinstance(raw_items, list):
            raw_items = []

        sorted_items = sorted(
            raw_items,
            key=lambda x: float(x.get("probabilidad_atraso") or 0.0),
            reverse=True,
        )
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
            self.schema_version = schema_version
            self.loaded_at = datetime.now(timezone.utc).isoformat()
            self.loaded_from = loaded_from

        logger.info(
            "DataStore cargado: source=%s mode=%s contratos=%d schema=%s",
            loaded_from,
            self.settings.data_mode,
            len(sorted_items),
            schema_version,
        )
        return {
            "source": loaded_from,
            "data_mode": self.settings.data_mode,
            "total_contratos": len(sorted_items),
            "loaded_at": self.loaded_at,
        }

    def status_snapshot(self) -> dict[str, Any]:
        with self._lock:
            return {
                "schema_version": self.schema_version,
                "data_mode": self.settings.data_mode,
                "loaded_from": self.loaded_from,
                "total_contratos": len(self.alertas),
                "loaded_at": self.loaded_at,
                "gestiones_backend": self.gestiones.backend_type,
                "azure_raw_inventory": _check_azure_raw_inventory(
                    self.settings.azure_connection_string,
                    self.settings.azure_raw_container,
                )
                if self.settings.azure_connection_string
                else None,
            }
