"""Pruebas automatizadas del Backend FastAPI de Gosti (v1.7 · schema_version 1.5)."""
from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.backend.config import ROOT_DIR, Settings
from app.backend.main import create_app


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    settings = Settings(
        data_dir=ROOT_DIR / "mocks",
        data_source="local",
        data_mode="mock",
        demo_user="jurado",
        demo_password="clave-super-segura",
        demo_secret_token="tok-test-gosti-123456",
        cors_origins=["https://hack-cis-26ii-1.onrender.com", "http://localhost:5173"],
        azure_connection_string="",
        azure_blob_container="serving",
        azure_raw_container="raw",
        cache_dir=tmp_path / "cache_serving",
        gestiones_db_path=tmp_path / "gestiones.db",
    )
    return TestClient(create_app(settings))


def _auth_headers(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "jurado", "password": "clave-super-segura"},
    )
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_is_public_and_exposes_no_sensitive_data(client: TestClient):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    body = res.json()
    assert body == {"status": "ok", "schema_version": "1.5", "data_mode": "mock"}


def test_protected_endpoints_reject_missing_or_bad_token(client: TestClient):
    for path in ["/api/v1/resumen", "/api/v1/alertas", "/api/v1/contratos/CLI10027"]:
        res = client.get(path)
        assert res.status_code == 401
        assert res.json()["code"] == "UNAUTHORIZED"

    res_bad = client.get("/api/v1/resumen", headers={"Authorization": "Bearer wrong"})
    assert res_bad.status_code == 401
    assert res_bad.json()["code"] == "UNAUTHORIZED"


def test_login_invalid_credentials(client: TestClient):
    res = client.post(
        "/api/v1/auth/login",
        json={"username": "jurado", "password": "incorrecta"},
    )
    assert res.status_code == 401
    assert res.json()["code"] == "INVALID_CREDENTIALS"


def test_resumen_and_alertas_filters(client: TestClient):
    headers = _auth_headers(client)

    res_r = client.get("/api/v1/resumen", headers=headers)
    assert res_r.status_code == 200
    assert res_r.json()["schema_version"] == "1.5"
    assert res_r.headers.get("cache-control") == "no-store"

    # Top 20% por defecto, sin trayecto_historico en el listado y ordenado desc
    res_a = client.get("/api/v1/alertas", headers=headers)
    assert res_a.status_code == 200
    body = res_a.json()
    assert body["schema_version"] == "1.5"
    assert body["total"] == len(body["items"])
    assert body["total"] > 0
    probs = [float(i.get("probabilidad_atraso") or 0.0) for i in body["items"]]
    assert probs == sorted(probs, reverse=True)
    assert all("trayecto_historico" not in i for i in body["items"])
    assert all(i.get("nivel_severidad") in {"VERDE", "AMBAR", "NARANJA", "ROJO"} for i in body["items"])

    # Filtro Escudo Anti-Fricción
    res_p = client.get("/api/v1/alertas?solo_protegidos=true", headers=headers)
    assert res_p.status_code == 200
    assert all(i["protegido"] is True for i in res_p.json()["items"])

    # Filtro por carril
    res_c = client.get("/api/v1/alertas?solo_top20=true&carril=SALUD_ACTIVO", headers=headers)
    assert res_c.status_code == 200
    assert all(i["carril_triage"] == "SALUD_ACTIVO" for i in res_c.json()["items"])


def test_detalle_contrato_and_gestion_persistence(client: TestClient):
    headers = _auth_headers(client)
    first_id = client.get("/api/v1/alertas", headers=headers).json()["items"][0]["id_contrato"]

    # Detalle sin trayecto y con trayecto
    d1 = client.get(f"/api/v1/contratos/{first_id}", headers=headers)
    assert d1.status_code == 200
    assert "trayecto_historico" not in d1.json()

    d2 = client.get(
        f"/api/v1/contratos/{first_id}?incluir_trayecto=true&dias=14",
        headers=headers,
    )
    assert d2.status_code == 200
    assert d2.json()["id_contrato"] == first_id

    # 404 para contrato inexistente
    d404 = client.get("/api/v1/contratos/CLI_NO_EXISTE", headers=headers)
    assert d404.status_code == 404
    assert d404.json()["code"] == "NOT_FOUND"

    # 400 para estado inválido
    p400 = client.patch(
        f"/api/v1/contratos/{first_id}/gestion",
        headers=headers,
        json={"estado": "invalido"},
    )
    assert p400.status_code == 400
    assert p400.json()["code"] == "INVALID_PARAMETER"

    # PATCH válido + verificación de persistencia en SQLite
    p200 = client.patch(
        f"/api/v1/contratos/{first_id}/gestion",
        headers=headers,
        json={
            "estado": "contactado",
            "opcion_rescate": "SOPORTE_OPERATIVO_PREVENTIVO",
            "nota": "Confirmó cita en taller mañana",
            "agente": "Ana",
        },
    )
    assert p200.status_code == 200
    assert p200.json()["estado"] == "contactado"

    d3 = client.get(f"/api/v1/contratos/{first_id}", headers=headers)
    assert d3.json()["gestion_humana"]["estado"] == "contactado"
    assert d3.json()["gestion_humana"]["agente"] == "Ana"

    # Reload y status autenticados
    s200 = client.get("/api/v1/admin/status", headers=headers)
    assert s200.status_code == 200
    assert s200.json()["gestiones_backend"] == "sqlite"
    assert s200.json()["total_contratos"] > 0

    r200 = client.post("/api/v1/admin/reload", headers=headers)
    assert r200.status_code == 200
    assert r200.json()["status"] == "reloaded"


def test_admin_token_and_reload_preserve_live_data(tmp_path: Path):
    empty_dir = tmp_path / "empty_serving"
    empty_dir.mkdir()
    settings = Settings(
        data_dir=ROOT_DIR / "mocks",
        data_source="local",
        data_mode="mock",
        demo_user="jurado",
        demo_password="clave-super-segura",
        demo_secret_token="tok-test-gosti-123456",
        cors_origins=["http://localhost:5173"],
        azure_connection_string="",
        azure_blob_container="serving",
        azure_raw_container="raw",
        cache_dir=tmp_path / "cache_serving",
        gestiones_db_path=tmp_path / "gestiones.db",
        admin_token="adm-secret-999",
    )
    app = create_app(settings)
    c = TestClient(app)
    headers = _auth_headers(c)

    # Sin X-Admin-Token debe rechazar con 403
    assert c.get("/api/v1/admin/status", headers=headers).status_code == 403
    assert c.post("/api/v1/admin/reload", headers=headers).status_code == 403

    # Con X-Admin-Token válido funciona
    admin_headers = {**headers, "X-Admin-Token": "adm-secret-999"}
    assert c.get("/api/v1/admin/status", headers=admin_headers).status_code == 200

    # Si una recarga apunta a carpeta vacía, no debe borrar los datos vivos en RAM
    app.state.store.settings = Settings(
        **{**settings.__dict__, "data_dir": empty_dir}
    )
    r503 = c.post("/api/v1/admin/reload", headers=admin_headers)
    assert r503.status_code == 503
    assert r503.json()["code"] == "RELOAD_FAILED"
    assert len(c.get("/api/v1/alertas", headers=headers).json()["items"]) > 0


def test_trayecto_dias_filter(client: TestClient):
    headers = _auth_headers(client)
    d2 = client.get(
        "/api/v1/contratos/CLI10027?incluir_trayecto=true&dias=2",
        headers=headers,
    )
    assert d2.status_code == 200
    trayecto = d2.json()["trayecto_historico"]
    assert trayecto["dias_consultados"] == 2
    assert trayecto["rango_desde"] == "2026-10-31"
    assert all(s["fecha"] >= "2026-10-31" for s in trayecto["segmentos"])


def test_external_trayectos_historicos_serving(tmp_path: Path):
    import json

    serving_dir = tmp_path / "serving"
    serving_dir.mkdir()
    (serving_dir / "resumen_modelo.json").write_text(
        json.dumps({"schema_version": "1.5", "total_contratos": 1}),
        encoding="utf-8",
    )
    (serving_dir / "alertas_cobranza.json").write_text(
        json.dumps(
            {
                "schema_version": "1.5",
                "items": [
                    {
                        "id_contrato": "CLI99999",
                        "codigo_unidad": "UNIT999",
                        "probabilidad_atraso": 0.91,
                        "en_top_20": True,
                        "protegido": False,
                        "carril_triage": "TELEMETRIA_CONTROL",
                        "contacto_optimo": {
                            "franja_horaria": "14:00-17:00",
                            "canal_sugerido": "WhatsApp",
                        },
                    }
                ],
            }
        ),
        encoding="utf-8",
    )
    (serving_dir / "trayectos_historicos.json").write_text(
        json.dumps(
            {
                "schema_version": "1.5",
                "fecha_corte": "2026-11-01",
                "total_contratos": 1,
                "by_contrato": {
                    "CLI99999": {
                        "disponible": True,
                        "fecha_corte": "2026-11-01",
                        "dias_consultados": 14,
                        "rango_desde": "2026-10-19",
                        "rango_hasta": "2026-11-01",
                        "puntos_incluidos": 4,
                        "max_puntos": 1200,
                        "gps_spike_excluidos": 0,
                        "nota_privacidad": "Uso interno autenticado.",
                        "segmentos": [
                            {
                                "id": "seg-old",
                                "fecha": "2026-10-20",
                                "hora_inicio": "08:00",
                                "hora_fin": "08:20",
                                "tipo": "drive",
                                "distancia_km": 4.2,
                                "duracion_min": 20,
                                "velocidad_prom_kmh": 12.6,
                                "unido_tras_silencio": False,
                                "puntos": [[-12.0464, -77.0428], [-12.05, -77.04]],
                            },
                            {
                                "id": "seg-new",
                                "fecha": "2026-10-30",
                                "hora_inicio": "10:00",
                                "hora_fin": "10:30",
                                "tipo": "drive",
                                "distancia_km": 6.5,
                                "duracion_min": 30,
                                "velocidad_prom_kmh": 13.0,
                                "unido_tras_silencio": True,
                                "puntos": [[-12.06, -77.03], [-12.07, -77.02]],
                            },
                        ],
                        "eventos": [],
                    }
                },
            }
        ),
        encoding="utf-8",
    )

    settings = Settings(
        data_dir=serving_dir,
        data_source="local",
        data_mode="real",
        demo_user="jurado",
        demo_password="clave-super-segura",
        demo_secret_token="tok-test-gosti-123456",
        cors_origins=["http://localhost:5173"],
        azure_connection_string="",
        azure_blob_container="serving",
        azure_raw_container="raw",
        cache_dir=tmp_path / "cache_serving",
        gestiones_db_path=tmp_path / "gestiones.db",
    )
    c = TestClient(create_app(settings))
    headers = _auth_headers(c)

    # El listado NUNCA debe exponer trayecto_historico ni coordenadas
    list_body = c.get("/api/v1/alertas", headers=headers).json()
    assert list_body["total"] == 1
    assert "trayecto_historico" not in list_body["items"][0]

    # Detalle sin incluir_trayecto no expone trayecto
    d_no = c.get("/api/v1/contratos/CLI99999", headers=headers).json()
    assert "trayecto_historico" not in d_no

    # Detalle bajo demanda con dias=7 filtra correctamente el tramo antiguo
    d_yes = c.get("/api/v1/contratos/CLI99999?incluir_trayecto=true&dias=7", headers=headers).json()
    tr = d_yes["trayecto_historico"]
    assert tr["disponible"] is True
    assert tr["dias_consultados"] == 7
    assert tr["rango_desde"] == "2026-10-26"
    assert len(tr["segmentos"]) == 1
    assert tr["segmentos"][0]["id"] == "seg-new"
    assert tr["puntos_incluidos"] == 2

    # Admin status reporta total_trayectos
    st = c.get("/api/v1/admin/status", headers=headers).json()
    assert st["total_trayectos"] == 1


def test_speech_ia_endpoint_auth_and_fallback(client: TestClient):
    # Sin token debe rechazar con 401
    r401 = client.post("/api/v1/contratos/CLI10027/speech-ia", json={})
    assert r401.status_code == 401

    headers = _auth_headers(client)
    first_id = client.get("/api/v1/alertas", headers=headers).json()["items"][0]["id_contrato"]

    # Contrato inexistente -> 404
    r404 = client.post("/api/v1/contratos/CLI_NO_EXISTE/speech-ia", headers=headers, json={})
    assert r404.status_code == 404

    # Con contexto de gestor (sin API key en test) -> fallback contextual seguro
    r200 = client.post(
        f"/api/v1/contratos/{first_id}/speech-ia",
        headers=headers,
        json={
            "contexto_gestor": "El conductor reportó visita al taller hoy por la mañana",
            "tono_objetivo": "Empático y cercano",
        },
    )
    assert r200.status_code == 200
    body = r200.json()
    assert body["id_contrato"] == first_id
    assert body["origen"] == "reglas_contextuales"
    assert isinstance(body["speech"], str) and len(body["speech"]) > 20
    assert "taller" in body["speech"].lower()
    assert len(body["guardrails_aplicados"]) >= 1
