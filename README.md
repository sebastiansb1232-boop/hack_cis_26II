<div align="center">
  <img src="app/frontend/public/gosti-hero.png" alt="Gosti — Mascota del proyecto" width="140" />
  <h1>Gosti — Inteligencia Preventiva para Cobranzas</h1>
  <p>
    <strong>Del volante a la cuota:</strong> anticipación de atrasos de 7 o más días combinando telemetría GPS e historial de pagos para <strong>Millennium</strong> (HACK[CIS] UNI 2026 — Equipo <em>El Dorado y Asociados</em>).
  </p>
  <p>
    <a href="https://hack-cis-26ii-1.onrender.com/">Demo Web (Render)</a> ·
    <a href="#arquitectura">Arquitectura</a> ·
    <a href="#inicio-rápido-local">Inicio rápido</a> ·
    <a href="#api-rest-schema_version-15">API v1</a> ·
    <a href="CONTEXT.md">Glosario de dominio</a>
  </p>
</div>

---

Gosti convierte las señales operativas de cada **Unidad** (telemetría GPS) y el comportamiento histórico de cada **Contrato** (cuotas y pagos) en una cola priorizada de gestión preventiva anti-*ghosting* para el equipo de cobranzas.

> [!IMPORTANT]
> **Privacidad y cumplimiento (Ley N.° 29733):** Ningún dato real (`data/`, `outputs/`, `*.xlsx`, `*.parquet`) ni credencial (`.env`, `X-API-Key`, tokens) se versiona en Git. Nunca se exponen `lat`, `lng` ni `address` en listados (`/api/v1/alertas`) ni mapas globales de flota; el mapa histórico OpenStreetMap/Leaflet se carga **únicamente bajo demanda y autenticado** para una sola unidad seleccionada (`GET /api/v1/contratos/{id}?incluir_trayecto=true&dias=7|14`) desde `serving/trayectos_horarios.parquet` privado. Todos los endpoints de datos exigen Bearer Token (`401` sin login) y los datos en la nube privada se eliminan al cierre de la hackathon.

## Capacidades principales

- **Predicción calibrada con validación temporal estricta:** `LGBMClassifier` validado en *rolling-origin* sobre 4 cortes maduros (`2026-09-20` a `2026-10-11`, sin censura ni fugas) reportando `Recall@20% Global`, `Recall@20% Nuevos Episodios` y *uplift* al sumar GPS.
- **3 Carriles de Triage y 6 Arquetipos de Riesgo:**
  - `TELEMETRIA_CONTROL`: `UNIDAD_BLOQUEADA` (prioridad máxima ante bloqueo activo) y `SILENCIO_GPS_RIESGO`.
  - `SALUD_ACTIVO`: `ALERTA_EVENTO_CRITICO` (`Crash Detection`) y `CAIDA_SUBITA_ACTIVIDAD`.
  - `ESTRES_FLUJO`: `ESTRES_LIQUIDEZ` y `RIESGO_INCUMPLIMIENTO`.
- **Escudo Anti-Fricción unificado:** aparta de la cobranza dura a Contratos con `PREPAGADO_TOTAL` (`0.0` en el CSV oficial) y `SILENCIO_GPS_TECNICO` (`en_top_20: false`), y señala `PREPAGADO_PARCIAL_SEM45` (cubiertos en semana 45, evaluados en semana 46).
- **Clasificación aditiva de severidad (`nivel_severidad`):** etiqueta cada contrato en `ROJO` ($\ge 0.80$), `NARANJA` ($[0.65, 0.80)$), `AMBAR` ($[0.35, 0.65)$) o `VERDE` ($< 0.35$) desde `config/reglas_cobranza.json` sin alterar las probabilidades de los CSVs; se muestra con badge propio en `Cartera`, `ClientActionRail` y en la tarjeta flotante de semáforo (lupita por fila en `Agenda`).
- **Semáforo de Fricción Vial híbrido (`contacto_optimo`):** calcula la ventana histórica de baja operación (`08:00–19:00` Lima) combinando telemetría propia (`1–15 km/h`, `idle_duration`, frenado/aceleración brusca) con horarios punta de Lima (TomTom Traffic Index) parametrizados localmente, más día habitual de pago y selector `LLAMADA_PREVENTIVA` vs. `WHATSAPP_CORTO_1_DIGITO`.
- **Explicabilidad y soporte al Gestor:** Top 3 factores SHAP traducidos a español (`motivos_negocio`), `resiliencia` condicional al par `(segmento_antiguedad, arquetipo_id)`, `guia_servicios_millennium` (`requiere_verificacion_crm: true`), `meta_rescate`, guiones WhatsApp copiables (`opciones_rescate`) y **generador opcional de speech personalizado con IA** (`POST /api/v1/contratos/{id}/speech-ia`, compatible con DeepSeek / Gemini / OpenAI usando `urllib.request`, sin PII ni mención de GPS/score, con fallback determinístico seguro y edición directa en la consola).
- **Cambio de regla en vivo sin tocar código:** todos los umbrales, arquetipos, guiones y horarios punta se parametrizan en `config/reglas_cobranza.json`, con cálculo automático de `delta_cambio_regla`.

## Arquitectura

```mermaid
flowchart LR
    A["Millennium Tracker API v1\n(X-API-Key, batch ~35 req/min)"] --> B["ingesta/fetch_gps.py\nUTC -> Lima, sin PII"]
    C["Excel Cuotas y Pagos\n(corte 2026-11-01)"] --> D["ml/run_pipeline.py\nLightGBM + SHAP + Triage v1.5"]
    B --> E["Azure Blob Storage (privado)\nraw/ (Parquets + log)"]
    E --> D
    D --> F["outputs/evaluacion_predicciones.csv\n(492 Contratos)"]
    D --> G["Azure Blob Storage (privado)\nserving/ (2 JSON v1.5)"]
    G --> H["app/backend (FastAPI)\nAzure App Service + caché disco/RAM"]
    H --> I["app/frontend (React + Vite)\nRender Static Site"]
```

## Estructura del repositorio

| Ruta | Descripción |
| :--- | :--- |
| `app/backend/` | API FastAPI (`schema_version: "1.5"`), auth Bearer, caché Azure Blob + respaldo en disco, trayectos bajo demanda, generador `speech_llm.py` con guardrails y SQLite/RAM para gestiones. |
| `app/frontend/` | Consola web Gosti (React 18 + TypeScript + Vite) con Landing, Login, Agenda Priorizada + lupita semáforo, 3 Carriles, Escudo, Resumen, Speech IA editable, Tour guiado y tema Claro/Oscuro. |
| `ingesta/` | Sincronización batch controlada desde Millennium Tracker API v1 (`fetch_gps.py` y `fetch_trayectos.py`) con subida opcional a Azure Blob `raw/` y `serving/`. |
| `ml/` | Pipeline completo Data & ML (`clean_excel`, `features_pagos`, `features_gps`, `train_validate`, `train_cuota`, `explain_and_triage`, `export_artifacts`, `validate_outputs`, `run_pipeline`). |
| `predicciones/` | Entregables CSV oficiales de la hackathon (`predicciones_contrato.csv` — 492 contratos y `predicciones_cuota.csv` — 702 cuotas). |
| `config/` | Reglas de cobranza parametrizables (`reglas_cobranza.json`) con umbrales, arquetipos, guiones y referencia TomTom Lima. |
| `mocks/` | Artefactos JSON sintéticos (`schema_version: "1.5"`) para desarrollo local y fallback seguro. |
| `tests/` | Suite de pruebas `pytest` del pipeline ML, validador QA y backend FastAPI. |
| `docs/` y `CONTEXT.md` | Especificación congelada v1.7, spec de migración Rol 2, ADRs (`docs/adr/`) y glosario de dominio. |

## Inicio rápido (local)

### 1. Ingesta batch GPS (opcional si ya tienes los Parquet en `data/raw/`)

```bash
pip install -r ingesta/requirements.txt

# Piloto rápido de 5 unidades para validar API y formato:
python ingesta/fetch_gps.py --limit 5

# Descarga completa + respaldo en contenedor privado raw/ de Azure Storage:
python ingesta/fetch_gps.py --upload-azure
```

### 2. Pipeline Data & ML y auditoría QA

```bash
python ml/run_pipeline.py       # Detecta automáticamente GPS en data/raw/ (o corre Baseline Solo Pagos)
python ml/validate_outputs.py   # Audita CSV (492 filas), 2 JSON v1.5, anti-NaN y cero PII
pytest -q                       # Ejecuta la suite completa de pruebas
```

> [!NOTE]
> En modo `BASELINE_SOLO_PAGOS` sobre el Excel oficial al `2026-11-01`, el pipeline completa en ~9 s con `Recall@20% Global = 0.5904`, `Recall@20% Nuevos Episodios = 0.5846` y `ROC-AUC = 0.8737` (492 Contratos, 98 en Top 20%, 12 en Escudo Anti-Fricción).

### 3. Backend FastAPI (`app/backend/`)

```bash
pip install -r requirements.txt
# Configurar DEMO_USER, DEMO_PASSWORD y DEMO_SECRET_TOKEN en .env o entorno
# Opcional: MILLENNIUM_DATA_DIR=data/serving (por defecto usa mocks/)
uvicorn app.backend.main:app --host 0.0.0.0 --port 8000 --reload
```

### 4. Frontend Gosti (`app/frontend/`)

```bash
cd app/frontend
npm install
npm run dev   # http://127.0.0.1:5173
```

> [!TIP]
> Si quieres probar el frontend de forma aislada sin levantar FastAPI, ejecuta `node dev-mock-server.mjs` en otra terminal dentro de `app/frontend/` (usuario de desarrollo: `demo` / `demo`).

## API REST (`schema_version: "1.5"`)

| Método y ruta | Auth | Propósito |
| :--- | :---: | :--- |
| `GET /api/v1/health` | Pública | Estado del servicio, `schema_version` y `data_mode` (`mock` \| `real`). |
| `POST /api/v1/auth/login` | Pública | Autenticación contra `DEMO_USER` / `DEMO_PASSWORD`; devuelve token Bearer. |
| `GET /api/v1/resumen` | Bearer | KPIs Top 20%, métricas *rolling-origin* (Global + Nuevos), Escudo, carriles y Hallazgo Bonus. |
| `GET /api/v1/alertas` | Bearer | Lista de 492 Contratos con filtros (`solo_top20`, `carril`, `franja`, `canal`, `alerta_invisible`, `solo_protegidos`, `motivo_proteccion`, `q`). |
| `GET /api/v1/contratos/{id_contrato}` | Bearer | Ficha Triage completa (`nivel_severidad`, `contacto_optimo`, `resiliencia`, `guia_servicios_millennium`, SHAP, guiones) + `?incluir_trayecto=true&dias=7\|14` bajo demanda. |
| `PATCH /api/v1/contratos/{id_contrato}/gestion` | Bearer | Registra estado de gestión humana (SQLite si se define `GESTIONES_DB_PATH` o RAM). |
| `POST /api/v1/contratos/{id_contrato}/speech-ia` | Bearer | Propone un guion personalizado con LLM (DeepSeek/Gemini/OpenAI) bajo guardrails anti-PII y fallback determinístico. |
| `GET /api/v1/admin/status` | Bearer | Verifica presencia de insumos en contenedor privado `raw/` (solo booleanos). |
| `POST /api/v1/admin/reload` | Bearer | Recarga `alertas_cobranza.json` y `resumen_modelo.json` en caliente sin reiniciar Azure. |

## Despliegue Cloud (Azure + Render)

- **Backend (Azure App Service — `millennium-api-hackcis`):** desplegado automáticamente en push a `main` vía `.github/workflows/main_millennium-api-hackcis.yml`.
  - Comando de inicio: `python -m uvicorn app.backend.main:app --host 0.0.0.0 --port 8000`
  - Variables de entorno requeridas: `MILLENNIUM_DATA_DIR=azure`, `AZURE_STORAGE_CONNECTION_STRING`, `AZURE_BLOB_CONTAINER=serving`, `DEMO_USER`, `DEMO_PASSWORD`, `DEMO_SECRET_TOKEN`, `CORS_ORIGINS`, `GESTIONES_DB_PATH=/home/data/gestiones.db`.
- **Frontend (Render Static Site):** alojado en [hack-cis-26ii-1.onrender.com](https://hack-cis-26ii-1.onrender.com/) apuntando al backend en Azure.

## Documentación de referencia

- [CONTEXT.md](CONTEXT.md) — Glosario de dominio del proyecto.
- [docs/documento_t_cnico_y_operativo_v1_7_millennium.md](docs/documento_t_cnico_y_operativo_v1_7_millennium.md) — Documento técnico y operativo congelado v1.7.
- [docs/arquitectura_frontend_backend_y_contratos_v1_7_millennium.md](docs/arquitectura_frontend_backend_y_contratos_v1_7_millennium.md) — Contratos de API y arquitectura v1.7.
- [docs/eda_diccionario_y_feature_engineering.md](docs/eda_diccionario_y_feature_engineering.md) — EDA, diccionario de datos e ingeniería de características (E1 y E2).
- [docs/spec_migracion_rol2_v1_5.md](docs/spec_migracion_rol2_v1_5.md) — Especificación del pipeline Data & ML (`schema_version: "1.5"`).
- [docs/adr/0001-csv-granularidad-contrato-492.md](docs/adr/0001-csv-granularidad-contrato-492.md), [docs/adr/0002-friccion-vial-hibrida-local-sin-google-maps.md](docs/adr/0002-friccion-vial-hibrida-local-sin-google-maps.md) y [docs/adr/0003-entregable2-cuota-e-ingesta-incremental-nov8.md](docs/adr/0003-entregable2-cuota-e-ingesta-incremental-nov8.md) — Decisiones de arquitectura registradas.
- [app/frontend/DESIGN.md](app/frontend/DESIGN.md) — Decisiones de diseño UX/UI y accesibilidad de la consola Gosti.
