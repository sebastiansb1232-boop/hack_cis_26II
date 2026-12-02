"""Configuración centralizada por variables de entorno (Ley N.° 29733).

Ninguna credencial, token ni cadena de conexión se hardcodea en el repositorio.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "https://hack-cis-26ii-1.onrender.com",
]


def _parse_origins(raw: str | None) -> list[str]:
    if not raw:
        return list(DEFAULT_CORS_ORIGINS)
    origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    return origins or list(DEFAULT_CORS_ORIGINS)


@dataclass(frozen=True)
class Settings:
    data_dir: Path
    data_source: str  # "local" | "azure_blob"
    data_mode: str  # "mock" | "real"
    demo_user: str
    demo_password: str
    demo_secret_token: str
    cors_origins: list[str]
    azure_connection_string: str
    azure_blob_container: str
    azure_raw_container: str
    cache_dir: Path
    gestiones_db_path: Path | None
    admin_token: str = ""
    deepseek_api_key: str = ""
    deepseek_model: str = "deepseek-chat"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"


def load_settings() -> Settings:
    raw_data_dir = os.getenv("MILLENNIUM_DATA_DIR", "").strip()
    azure_conn = os.getenv("AZURE_STORAGE_CONNECTION_STRING", "").strip()
    azure_container = os.getenv("AZURE_BLOB_CONTAINER", "serving").strip() or "serving"
    azure_raw_container = os.getenv("AZURE_RAW_CONTAINER", "raw").strip() or "raw"
    explicit_source = os.getenv("MILLENNIUM_DATA_SOURCE", "").strip().lower()

    if explicit_source == "azure_blob" or raw_data_dir.lower() in {"azure", "azure_blob"}:
        data_source = "azure_blob"
        data_dir = ROOT_DIR / "data" / "serving"
        data_mode = "real"
    else:
        data_source = "local"
        if raw_data_dir:
            p = Path(raw_data_dir)
            data_dir = p if p.is_absolute() else (ROOT_DIR / p)
        else:
            data_dir = ROOT_DIR / "mocks"
        data_mode = "mock" if data_dir.name == "mocks" else "real"

    cors_raw = os.getenv("CORS_ORIGINS") or os.getenv("ALLOWED_ORIGINS")

    raw_cache = os.getenv("SERVING_CACHE_DIR", "").strip()
    if raw_cache:
        cp = Path(raw_cache)
        cache_dir = cp if cp.is_absolute() else (ROOT_DIR / cp)
    elif Path("/home/data").exists():
        cache_dir = Path("/home/data/cache_serving")
    else:
        cache_dir = ROOT_DIR / "data" / "cache_serving"

    raw_db = os.getenv("GESTIONES_DB_PATH", "").strip()
    gestiones_db_path: Path | None = None
    if raw_db:
        p = Path(raw_db)
        gestiones_db_path = p if p.is_absolute() else (ROOT_DIR / p)

    return Settings(
        data_dir=data_dir,
        data_source=data_source,
        data_mode=data_mode,
        demo_user=os.getenv("DEMO_USER", "").strip(),
        demo_password=os.getenv("DEMO_PASSWORD", "").strip(),
        demo_secret_token=os.getenv("DEMO_SECRET_TOKEN", "").strip(),
        cors_origins=_parse_origins(cors_raw),
        azure_connection_string=azure_conn,
        azure_blob_container=azure_container,
        azure_raw_container=azure_raw_container,
        cache_dir=cache_dir,
        gestiones_db_path=gestiones_db_path,
        admin_token=os.getenv("ADMIN_TOKEN", "").strip(),
        deepseek_api_key=os.getenv("DEEPSEEK_API_KEY", "").strip(),
        deepseek_model=os.getenv("DEEPSEEK_MODEL", "deepseek-chat").strip() or "deepseek-chat",
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
        openai_api_key=os.getenv("OPENAI_API_KEY", "").strip(),
        openai_model=os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini",
    )
