# AGENTS.md — Guía del repositorio para agentes e integrantes

Este documento orienta a cualquier agente o integrante del equipo (**El Dorado y Asociados**) sobre dónde vive cada parte de **Gosti** (reto *Del volante a la cuota* de **Millennium**, HACK[CIS] UNI 2026) y cuáles son sus reglas no negociables.

## 1. Fuentes de verdad

Lee siempre antes de editar:
- `docs/documento_t_cnico_y_operativo_v1_7_millennium.md` (reglas de negocio, hallazgos, privacidad, 3 carriles, Semáforo Anti-Ghosting).
- `docs/arquitectura_frontend_backend_y_contratos_v1_7_millennium.md` (contratos JSON `schema_version: "1.5"`, endpoints `/api/v1/*`, esquemas Parquet de ingesta).
- `app/frontend/DESIGN.md` (decisiones de diseño UX/UI del frontend Gosti).

## 2. Mapa de carpetas

```text
hack_cis_26II/
├── app/
│   ├── frontend/          # Aplicación web Gosti (React + TypeScript + Vite) + dev-mock-server.mjs
│   └── backend/           # Servicio FastAPI v1.7 (Auth Bearer + /api/v1/* leyendo data/serving/ o mocks/)
├── ingesta/               # Descarga batch Millennium Tracker API v1 (`fetch_gps.py`, `fetch_trayectos.py`)
├── ml/                    # Pipeline Data & ML (limpieza Excel, features pagos/GPS, LightGBM, SHAP, triage, cuota, validación)
├── config/
│   └── reglas_cobranza.json
├── mocks/                 # Contratos JSON sintéticos para desarrollo/demo sin datos reales
│   ├── alertas_cobranza.json
│   └── resumen_modelo.json
├── predicciones/          # Entregables CSV oficiales (`predicciones_contrato.csv` 492 y `predicciones_cuota.csv` 702)
├── scripts/               # Utilitarios de descarga batch hacia Millennium Tracker API v1
├── tests/                 # Pruebas unitarias y de pipeline ML (pytest)
├── docs/                  # Documentación técnica, arquitectura v1.7, EDA/diccionario y ADRs (0001–0003)
├── data/                  # IGNORADO EN GIT (Excel/CSV reales, Parquet y JSON de serving)
└── outputs/               # IGNORADO EN GIT (salidas locales de ejecución del pipeline)
```

## 3. Reglas estrictas (no romper)

1. **Privacidad (Ley N.° 29733):**
   - Nunca subir `data/`, `outputs/`, `.env`, `*.xlsx`, `*.parquet`, `X-API-Key` ni contraseñas reales a Git.
   - Nunca exponer coordenadas (`lat`, `lng`), direcciones (`address`) ni mapas globales de flota en los listados (`/api/v1/alertas`).
   - El mapa histórico con OpenStreetMap/Leaflet está autorizado **únicamente bajo demanda para uso interno autenticado** sobre una sola unidad seleccionada (`GET /api/v1/contratos/{id}?incluir_trayecto=true&dias=7|14`), al corte `2026-11-01`, sin direcciones ni coordenadas textuales y sin unir tramos separados por silencios.
2. **Autenticación obligatoria:**
   - Todos los endpoints de datos (`/api/v1/resumen`, `/api/v1/alertas`, `/api/v1/contratos/{id}`, `PATCH .../gestion`, `POST .../speech-ia`) exigen Bearer Token (`401` sin login).
   - El frontend no debe cargar ni mostrar datos de contratos sin token válido.
3. **Integridad de datos y `null` vs `0`:**
   - Nunca convertir `null` en `0`. Métricas GPS en `null` deben mostrarse como `"Pendiente de ingesta GPS"` o `"Sin dato"`.
   - Si `estado_gps === "SIN_SENAL"`, mostrar `"Sin señal GPS. No asumir inactividad"`.
   - Nunca presentar franjas históricas como disponibilidad en tiempo real ni simular conexiones al CRM interno / WhatsApp / App Lizzo.
4. **Cero llamadas en vivo a Millennium Tracker desde la web:** el backend solo lee caché/archivos procesados (`mocks/` o `data/serving/`).

## 4. Comandos rápidos de desarrollo (Windows / PowerShell)

> En Windows usar `npm.cmd` / `npx.cmd` si PowerShell restringe scripts `.ps1`.

```powershell
# Terminal 1: Mock API local con Auth Bearer (puerto 8000)
cd app\frontend
node dev-mock-server.mjs

# Terminal 2: Frontend Gosti (puerto 5173 con proxy /api -> 8000)
cd app\frontend
npm.cmd install
npm.cmd run dev

# Verificación TypeScript y build de producción
cd app\frontend
npx.cmd tsc --noEmit
npm.cmd run build
```

Credenciales locales por defecto de `dev-mock-server.mjs` (solo desarrollo local, configurables por `DEMO_USER` / `DEMO_PASSWORD`): `demo` / `demo`.

### Variables de entorno: modo Mock vs. Datos reales (no está hardcodeado)

Ni el frontend ni el backend hardcodean el modo `mock`. El backend (`app/backend/config.py`, `load_settings()`) resuelve la fuente de datos automáticamente según las variables de entorno presentes (y el frontend lee `data_mode` dinámicamente desde `GET /api/v1/health`):

1. **Producción en Azure Blob Storage (`data_mode="real"`):**
   - `MILLENNIUM_DATA_SOURCE=azure_blob` (o `MILLENNIUM_DATA_DIR=azure_blob`)
   - `AZURE_STORAGE_CONNECTION_STRING=<cadena-de-conexion>`
   - `AZURE_BLOB_CONTAINER=serving` (opcional, por defecto `"serving"`)
   - `AZURE_RAW_CONTAINER=raw` (opcional, por defecto `"raw"`)
   - `SERVING_CACHE_DIR` (opcional, carpeta local de caché para artefactos descargados)
2. **Datos reales en disco local (`data_mode="real"`):**
   - `MILLENNIUM_DATA_DIR=data/serving` (o la ruta donde el pipeline ML generó `alertas_cobranza.json`, `resumen_modelo.json` y `trayectos_horarios.parquet`).
   - Todo directorio distinto de `mocks` activa `data_mode="real"`.
3. **Fallback de desarrollo (`data_mode="mock"`):**
   - Solo se activa cuando ni `MILLENNIUM_DATA_SOURCE` ni `MILLENNIUM_DATA_DIR` están definidos, leyendo `mocks/`.

Variables adicionales de seguridad y despliegue en `app/backend/config.py`:
- `DEMO_USER`, `DEMO_PASSWORD`, `DEMO_SECRET_TOKEN` (credenciales y firma Bearer; no se hardcodean en el código).
- `ADMIN_TOKEN` (token opcional para endpoints administrativos).
- `CORS_ORIGINS` (o `ALLOWED_ORIGINS`, lista separada por comas).
- `GESTIONES_DB_PATH` (ruta SQLite para persistir gestiones registradas vía `PATCH /api/v1/contratos/{id}/gestion`).
- `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL`, `GEMINI_API_KEY` / `GEMINI_MODEL`, `OPENAI_API_KEY` / `OPENAI_MODEL` (opcionales para `POST /api/v1/contratos/{id}/speech-ia` en `app/backend/speech_llm.py`; si no están definidos, usa fallback determinístico seguro).

## 5. Protección de Infraestructura, Backend, Azure y Render (NO romper deploys)

Lee estas reglas **antes** de editar archivos o sobrescribir resultados en `main` o en Azure Blob Storage:

### Archivos PROHIBIDOS de romper o mover (rompen el deploy automático)
- `requirements.txt` (en la raíz): lo usa GitHub Actions para desplegar Azure App Service (`pip install -r requirements.txt`). **NO agregues `lightgbm`, `shap`, `pandas`, `pyarrow` ni `scikit-learn` aquí** — debe contener únicamente las librerías ligeras del backend (`fastapi`, `uvicorn`, `pydantic`, `azure-storage-blob`).
- `.github/workflows/main_millennium-api-hackcis.yml`: pipeline OIDC hacia Azure App Service (`millennium-api-hackcis`). No modificar ni borrar.
- `app/__init__.py` y `app/backend/*` (`config.py`, `storage.py`, `main.py`, `requirements.txt`): el servidor en Azure arranca con `python -m uvicorn app.backend.main:app --host 0.0.0.0 --port 8000`. No renombrar la carpeta ni alterar las rutas `/api/v1/*`.
- `app/frontend/*`: Render Static Site compila con `Root Directory: app/frontend`, comando `npm install && npm run build`, `Publish Directory: dist`.

### Qué SÍ puedes editar y sobrescribir libremente (cero riesgo para producción)
- Todo dentro de `ml/`, `config/reglas_cobranza.json`, `tests/` y documentación acordada.
- Los 2 JSON en el contenedor privado `serving/` de Azure Blob Storage (`alertas_cobranza.json` y `resumen_modelo.json`) con `overwrite=True`.
- Los CSV de entregables en el contenedor privado `outputs/` (`predicciones_contrato.csv`, `predicciones_cuota.csv`).

### Contrato exacto que espera el Backend (`app/backend/main.py`) al leer `serving/`
El backend en Azure corre con `MILLENNIUM_DATA_DIR=azure` (lee desde Azure Blob privado `serving/` y mantiene espejo local en `/home/data/cache_serving/`). Al regenerar y subir los 2 JSON:
1. **`alertas_cobranza.json`:**
   - `"schema_version": "1.5"`
   - `"items": [...]` (lista de contratos). Cada ítem **debe** incluir:
     - `"id_contrato"` (string único, índice O(1))
     - `"codigo_unidad"` (string)
     - `"probabilidad_atraso"` (float `0.0–1.0` o `null`)
     - `"nivel_severidad"` (opcional/aditivo: `"VERDE"` | `"AMBAR"` | `"NARANJA"` | `"ROJO"`, con respaldo automático en `storage.py`)
     - `"en_top_20"` (bool), `"protegido"` (bool), `"motivo_proteccion"` (string o `null`)
     - `"carril_triage"` (`"SALUD_ACTIVO"` | `"ESTRES_FLUJO"` | `"TELEMETRIA_CONTROL"`)
     - `"alerta_invisible_gps"` (bool)
     - `"contacto_optimo"`: objeto con `"franja_horaria"` y `"canal_sugerido"`
   - **Privacidad (Ley N.° 29733):** nunca incluir `lat`, `lng`, `address` ni convertir `null` en `0` cuando `estado_gps == "SIN_SENAL"`.
2. **`resumen_modelo.json`:** debe incluir `"schema_version": "1.5"` y respetar los tipos de `app/frontend/src/types/api.ts`.
3. **Validación obligatoria antes de subir:** ejecutar siempre `python ml/validate_outputs.py` antes de sobrescribir `serving/`.

### Cómo refrescar la web en producción tras sobrescribir `serving/` (sin reiniciar Azure)
1. Subir `alertas_cobranza.json` y `resumen_modelo.json` al contenedor `serving/` de Azure Blob Storage (`overwrite=True`).
2. Autenticarse vía `POST https://millennium-api-hackcis-g9azg4fkbnh4h9cn.chilecentral-01.azurewebsites.net/api/v1/auth/login` con `DEMO_USER` y `DEMO_PASSWORD` para obtener `access_token`.
3. Recargar memoria vía `POST https://millennium-api-hackcis-g9azg4fkbnh4h9cn.chilecentral-01.azurewebsites.net/api/v1/admin/reload` con header `Authorization: Bearer <access_token>`.
   - Respuesta esperada: `{"status": "reloaded", "schema_version": "1.5", "source": "azure_blob", "data_mode": "real", "total_contratos": 492, ...}`.
   - La web en `https://hack-cis-26ii-1.onrender.com/` reflejará los nuevos resultados al instante.

### Insumos ya descargados en Azure Blob privado (`raw/`) — NO volver a descargar la API
- **Entregable 1 (`<= 2026-11-01`, 498/498 unidades, 0 errores):** `gps_tramos.parquet` (`3,052,520` filas), `gps_eventos.parquet` (`2,551,172` filas), `ingesta_log.json`, `millennium-cuotas-y-pagos-1nov.xlsx`, `plantilla_predicciones.csv` (492).
- **Entregable 2 (`2026-11-02` a `2026-11-08`, 351/351 unidades):** `gps_tramos_sem_nov2_8.parquet` (`560,959` filas), `gps_eventos_sem_nov2_8.parquet` (`501,095` filas), `ingesta_log_sem_nov2_8.json`, `plantilla_predicciones_cuota.csv` (702).

### Regla inviolable de Git (Ley N.° 29733)
- **NUNCA** subir `.env`, `data/`, `outputs/`, `*.xlsx`, `*.parquet`, `*.db`, `*.csv` reales, `X_API_KEY`, `DEMO_PASSWORD` ni `AZURE_STORAGE_CONNECTION_STRING` a GitHub.
