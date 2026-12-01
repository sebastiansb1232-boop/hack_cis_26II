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
├── ml/                    # Pipeline Data & ML (limpieza Excel, features pagos/GPS, LightGBM, SHAP, triage, validación)
├── config/
│   └── reglas_cobranza.json
├── mocks/                 # Contratos JSON sintéticos para desarrollo/demo sin datos reales
│   ├── alertas_cobranza.json
│   └── resumen_modelo.json
├── scripts/               # Utilitarios de descarga batch hacia Millennium Tracker API v1
├── tests/                 # Pruebas unitarias y de pipeline ML (pytest)
├── docs/                  # Documentación técnica y arquitectura v1.7 (fuente de verdad)
├── data/                  # IGNORADO EN GIT (Excel/CSV reales, Parquet y JSON de serving)
├── outputs/               # IGNORADO EN GIT (evaluacion_predicciones.csv)
├── api/                   # [Heredado] Esqueleto inicial v0.1.0 (mantener hasta migrar despliegue a app/backend)
├── web/                   # [Heredado] Esqueleto estático inicial (reemplazado por app/frontend)
└── explorer/              # [Heredado] Visor exploratorio de telemetría
```

## 3. Reglas estrictas (no romper)

1. **Privacidad (Ley N.° 29733):**
   - Nunca subir `data/`, `outputs/`, `.env`, `*.xlsx`, `*.parquet`, `X-API-Key` ni contraseñas reales a Git.
   - Nunca exponer coordenadas (`lat`, `lng`), direcciones (`address`) ni mapas globales de flota en los listados (`/api/v1/alertas`).
   - El mapa histórico con OpenStreetMap/Leaflet está autorizado **únicamente bajo demanda para uso interno autenticado** sobre una sola unidad seleccionada (`GET /api/v1/contratos/{id}?incluir_trayecto=true&dias=7|14`), al corte `2026-11-01`, sin direcciones ni coordenadas textuales y sin unir tramos separados por silencios.
2. **Autenticación obligatoria:**
   - Todos los endpoints de datos (`/api/v1/resumen`, `/api/v1/alertas`, `/api/v1/contratos/{id}`, `PATCH .../gestion`) exigen Bearer Token (`401` sin login).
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
