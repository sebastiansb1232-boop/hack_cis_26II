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
