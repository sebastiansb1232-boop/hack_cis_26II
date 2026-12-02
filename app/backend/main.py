"""Backend FastAPI de Gosti — Millennium Risk Triage API (v1.7 · schema_version 1.5).

Características:
- Autenticación Bearer obligatoria en todos los endpoints de datos (Ley N.° 29733).
- 3 endpoints core + login + health + PATCH gestión + estado/recarga autenticada.
- Lectura ultra rápida desde RAM con índice O(1) (Local `mocks/`|`data/serving/` o Azure Blob privado con caché en disco).
- Sanitización defensiva de privacidad: nunca expone `lat`, `lng` ni `address` en listados.
- Compresión GZip y cabeceras de seguridad (`Cache-Control: no-store`, `X-Frame-Options: DENY`).
"""
from __future__ import annotations

import hmac
from datetime import date, timedelta
from typing import Any, Optional

from fastapi import Depends, FastAPI, Header, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.backend.config import Settings, load_settings
from app.backend.speech_llm import generate_personalized_speech
from app.backend.storage import ESTADOS_VALIDOS, DataStore

FORBIDDEN_LIST_KEYS = frozenset(
    {"trayecto_historico", "lat", "lng", "latitude", "longitude", "address", "direccion", "coordenadas"}
)


class ApiError(Exception):
    def __init__(self, status: int, code: str, detail: str) -> None:
        self.status = status
        self.code = code
        self.detail = detail
        super().__init__(detail)


class LoginPayload(BaseModel):
    username: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)


class GestionPayload(BaseModel):
    estado: str
    opcion_rescate: Optional[str] = None
    nota: str = ""
    agente: str = "Gestor Cobranzas"


class SpeechIAPayload(BaseModel):
    opcion_id: Optional[str] = None
    contexto_gestor: str = Field(default="", max_length=300)
    tono_objetivo: Optional[str] = Field(default=None, max_length=60)


def _format_contract(
    item: dict[str, Any],
    gestion: dict[str, Any],
    *,
    include_trayecto: bool = False,
    dias: int = 7,
    trayecto_override: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Devuelve copia segura del contrato: bloquea coordenadas/direcciones en listados."""
    result = {k: v for k, v in item.items() if k not in FORBIDDEN_LIST_KEYS}
    result["gestion_humana"] = gestion

    if include_trayecto:
        embedded = item.get("trayecto_historico")
        if isinstance(embedded, dict) and embedded.get("disponible"):
            trayecto = embedded
        elif isinstance(trayecto_override, dict):
            trayecto = trayecto_override
        else:
            trayecto = embedded

        if isinstance(trayecto, dict):
            safe_dias = max(1, min(14, int(dias)))
            if trayecto.get("disponible"):
                filtered_trayecto = _filter_trayecto_by_dias(trayecto, safe_dias)
                result["trayecto_historico"] = filtered_trayecto
            else:
                result["trayecto_historico"] = {"disponible": False}
    return result


def _filter_trayecto_by_dias(trayecto: dict[str, Any], dias: int) -> dict[str, Any]:
    """Filtra segmentos y eventos del trayecto histórico al rango `dias` respecto al corte."""
    corte_str = str(trayecto.get("rango_hasta") or trayecto.get("fecha_corte") or "").strip()
    try:
        corte_date = date.fromisoformat(corte_str[:10])
    except ValueError:
        return {**trayecto, "dias_consultados": dias}

    desde_date = corte_date - timedelta(days=dias - 1)
    desde_iso = desde_date.isoformat()

    segmentos = [
        s
        for s in (trayecto.get("segmentos") or [])
        if str(s.get("fecha", "")) >= desde_iso
    ]
    eventos = [
        e
        for e in (trayecto.get("eventos") or [])
        if str(e.get("timestamp_lima", ""))[:10] >= desde_iso
    ]
    puntos_incluidos = sum(len(s.get("puntos") or []) for s in segmentos)
    return {
        **trayecto,
        "dias_consultados": dias,
        "rango_desde": desde_iso,
        "puntos_incluidos": puntos_incluidos,
        "segmentos": segmentos,
        "eventos": eventos,
    }


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or load_settings()
    store = DataStore(cfg)

    app = FastAPI(
        title="Gosti · Millennium Risk Triage API",
        version="1.5",
        description="API ligera con autenticación Bearer para Triage Anti-Ghosting de flota.",
    )

    app.state.settings = cfg
    app.state.store = store

    app.add_middleware(GZipMiddleware, minimum_size=500)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Admin-Token"],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        if request.url.path.startswith("/api/v1/") and request.url.path != "/api/v1/health":
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(ApiError)
    async def handle_api_error(_: Request, exc: ApiError):
        return JSONResponse(
            status_code=exc.status,
            content={"code": exc.code, "detail": exc.detail},
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation(_: Request, __: RequestValidationError):
        return JSONResponse(
            status_code=400,
            content={"code": "INVALID_PARAMETER", "detail": "Parámetros inválidos"},
        )

    def require_auth(authorization: Optional[str] = Header(default=None)) -> None:
        if not cfg.demo_secret_token:
            raise ApiError(
                500,
                "AUTH_NOT_CONFIGURED",
                "DEMO_SECRET_TOKEN no configurado en el servidor",
            )
        if not authorization or not authorization.startswith("Bearer "):
            raise ApiError(401, "UNAUTHORIZED", "Token Bearer requerido")
        token = authorization.removeprefix("Bearer ").strip()
        if not hmac.compare_digest(token, cfg.demo_secret_token):
            raise ApiError(401, "UNAUTHORIZED", "Token inválido")

    def require_admin(
        _: None = Depends(require_auth),
        x_admin_token: Optional[str] = Header(default=None),
    ) -> None:
        if cfg.admin_token:
            if not x_admin_token or not hmac.compare_digest(x_admin_token, cfg.admin_token):
                raise ApiError(403, "FORBIDDEN", "X-Admin-Token requerido o inválido")

    @app.get("/")
    def raiz():
        return {
            "servicio": "gosti-millennium-api",
            "schema_version": store.schema_version,
            "health": "/api/v1/health",
            "docs": "/docs",
        }

    @app.get("/api/v1/health")
    def health():
        return {
            "status": "ok",
            "schema_version": store.schema_version,
            "data_mode": cfg.data_mode,
        }

    @app.post("/api/v1/auth/login")
    def login(payload: LoginPayload):
        if not (cfg.demo_user and cfg.demo_password and cfg.demo_secret_token):
            raise ApiError(
                500,
                "AUTH_NOT_CONFIGURED",
                "Credenciales de demo no configuradas en el servidor",
            )
        ok_user = hmac.compare_digest(payload.username, cfg.demo_user)
        ok_pass = hmac.compare_digest(payload.password, cfg.demo_password)
        if not (ok_user and ok_pass):
            raise ApiError(401, "INVALID_CREDENTIALS", "Usuario o contraseña incorrectos")
        return {"access_token": cfg.demo_secret_token, "token_type": "bearer"}

    @app.get("/api/v1/resumen", dependencies=[Depends(require_auth)])
    def resumen():
        if not store.resumen:
            raise ApiError(500, "INTERNAL_ERROR", "resumen_modelo.json no está cargado")
        return store.resumen

    @app.get("/api/v1/alertas", dependencies=[Depends(require_auth)])
    def listar_alertas(
        solo_top20: bool = Query(True),
        carril: Optional[str] = Query(None),
        franja: Optional[str] = Query(None),
        canal: Optional[str] = Query(None),
        alerta_invisible: Optional[bool] = Query(None),
        solo_protegidos: Optional[bool] = Query(None),
        motivo_proteccion: Optional[str] = Query(None),
        q: Optional[str] = Query(None),
    ):
        gestiones = store.gestiones.get_all()
        q_norm = q.strip().lower() if q else ""

        items: list[dict[str, Any]] = []
        for a in store.alertas:
            contacto = a.get("contacto_optimo") or {}
            if solo_protegidos is True:
                if not a.get("protegido"):
                    continue
                if motivo_proteccion and a.get("motivo_proteccion") != motivo_proteccion:
                    continue
            else:
                if solo_top20 and not a.get("en_top_20"):
                    continue
                if carril and a.get("carril_triage") != carril:
                    continue
                if franja and contacto.get("franja_horaria") != franja:
                    continue
                if canal and contacto.get("canal_sugerido") != canal:
                    continue
                if (
                    alerta_invisible is not None
                    and bool(a.get("alerta_invisible_gps")) != alerta_invisible
                ):
                    continue

            if q_norm:
                id_str = str(a.get("id_contrato", "")).lower()
                unit_str = str(a.get("codigo_unidad", "")).lower()
                if q_norm not in id_str and q_norm not in unit_str:
                    continue

            cid = str(a["id_contrato"])
            items.append(
                _format_contract(
                    a,
                    gestiones.get(cid, {"estado": "pendiente"}),
                    include_trayecto=False,
                )
            )

        return {
            "schema_version": store.schema_version,
            "total": len(items),
            "items": items,
        }

    @app.get("/api/v1/contratos/{id_contrato}", dependencies=[Depends(require_auth)])
    def detalle_contrato(
        id_contrato: str,
        incluir_trayecto: bool = Query(False),
        dias: int = Query(7, ge=1, le=14),
    ):
        item = store.alertas_by_id.get(id_contrato)
        if not item:
            raise ApiError(404, "NOT_FOUND", f"Contrato {id_contrato} no encontrado")
        gestion = store.gestiones.get(id_contrato)
        trayecto_override = store.get_trayecto(id_contrato) if incluir_trayecto else None
        return {
            "schema_version": store.schema_version,
            **_format_contract(
                item,
                gestion,
                include_trayecto=incluir_trayecto,
                dias=dias,
                trayecto_override=trayecto_override,
            ),
        }

    @app.patch("/api/v1/contratos/{id_contrato}/gestion", dependencies=[Depends(require_auth)])
    def registrar_gestion(id_contrato: str, payload: GestionPayload):
        if payload.estado not in ESTADOS_VALIDOS:
            raise ApiError(
                400,
                "INVALID_PARAMETER",
                f"estado debe ser uno de {sorted(ESTADOS_VALIDOS)}",
            )
        if id_contrato not in store.alertas_by_id:
            raise ApiError(404, "NOT_FOUND", f"Contrato {id_contrato} no encontrado")

        record = store.gestiones.upsert(
            id_contrato=id_contrato,
            estado=payload.estado,
            opcion_rescate=payload.opcion_rescate,
            nota=payload.nota,
            agente=payload.agente,
        )
        return {
            "schema_version": store.schema_version,
            "id_contrato": id_contrato,
            **record,
        }

    @app.post("/api/v1/contratos/{id_contrato}/speech-ia", dependencies=[Depends(require_auth)])
    def generar_speech_ia(id_contrato: str, payload: SpeechIAPayload):
        """Propone un guion personalizado según situación del cliente (con guardrails y fallback seguro)."""
        item = store.alertas_by_id.get(id_contrato)
        if not item:
            raise ApiError(404, "NOT_FOUND", f"Contrato {id_contrato} no encontrado")
        result = generate_personalized_speech(
            item,
            cfg,
            opcion_id=payload.opcion_id,
            contexto_gestor=payload.contexto_gestor,
            tono_objetivo=payload.tono_objetivo,
        )
        return {
            "schema_version": store.schema_version,
            "id_contrato": id_contrato,
            **result,
        }

    @app.get("/api/v1/admin/status", dependencies=[Depends(require_admin)])
    def admin_status(check_raw: bool = Query(False)):
        """Estado operativo de la caché y artefactos privados (sin exponer secretos ni PII)."""
        return store.status_snapshot(check_raw=check_raw)

    @app.post("/api/v1/admin/reload", dependencies=[Depends(require_admin)])
    def recargar_datos():
        """Recarga los JSON desde disco o Azure Blob Storage sin reiniciar App Service."""
        try:
            meta = store.reload()
        except RuntimeError as exc:
            raise ApiError(503, "RELOAD_FAILED", str(exc)) from exc
        return {"status": "reloaded", "schema_version": store.schema_version, **meta}

    return app


app = create_app()
