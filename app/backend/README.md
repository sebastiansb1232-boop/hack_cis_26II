# Backend de Gosti (`app/backend/`)

Carpeta reservada para el servicio **FastAPI** de producción/demo cloud según la especificación congelada **v1.7** (`schema_version: "1.5"`).

- **Fuentes de verdad:**
  - `docs/arquitectura_frontend_backend_y_contratos_v1_7_millennium.md`
  - `docs/documento_t_cnico_y_operativo_v1_7_millennium.md`
- **Endpoints requeridos (`/api/v1`):**
  - `GET /api/v1/health` (público, sin datos sensibles)
  - `POST /api/v1/auth/login` (público, valida `DEMO_USER` y `DEMO_PASSWORD` desde env vars)
  - `GET /api/v1/resumen` (Bearer requerido)
  - `GET /api/v1/alertas` (Bearer requerido; filtros `solo_top20`, `carril`, `franja`, `canal`, `alerta_invisible`, `solo_protegidos`, `motivo_proteccion`, `q`)
  - `GET /api/v1/contratos/{id_contrato}` (Bearer requerido; soporta `incluir_trayecto=true` y `dias=7|14` opcionales)
  - `PATCH /api/v1/contratos/{id_contrato}/gestion` (Bearer requerido; registro en memoria para demo)
- **Origen de datos:** `MILLENNIUM_DATA_DIR` (`mocks/` en pruebas o `data/serving/` en nube privada, nunca consultando `millenniumtracker.com` en vivo).
- **Nota:** mientras no exista `app/backend/main.py`, el frontend puede probarse contra `app/frontend/dev-mock-server.mjs`. No eliminar `api/` heredado sin coordinar con los workflows de despliegue existentes.
