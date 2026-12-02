# Backend de Gosti (`app/backend/`)

Servicio **FastAPI** de producción/demo cloud según la especificación congelada **v1.7** (`schema_version: "1.5"`).

## Características
- **Autenticación Bearer obligatoria** (`POST /api/v1/auth/login` con `hmac.compare_digest` y `401` en todos los endpoints de datos sin token).
- **Lectura ultra rápida en RAM con índice O(1)** por `id_contrato`, respaldo automático de `nivel_severidad` (`ROJO`/`NARANJA`/`AMBAR`/`VERDE`) en `storage.py`, ordenamiento precalculado, compresión **GZip** y cabeceras de seguridad (`Cache-Control: no-store`).
- **Origen de datos dual y trayectos bajo demanda:** local (`MILLENNIUM_DATA_DIR=mocks` o `data/serving`) o **Azure Blob Storage privado** (`MILLENNIUM_DATA_DIR=azure` + `AZURE_STORAGE_CONNECTION_STRING` + `AZURE_BLOB_CONTAINER=serving`). Soporta `?incluir_trayecto=true&dias=7|14` en `GET /api/v1/contratos/{id_contrato}` leyendo `trayectos_horarios.parquet` bajo demanda para una sola unidad seleccionada.
- **Recarga en caliente autenticada:** `POST /api/v1/admin/reload` actualiza los JSON desde Azure Blob o disco sin reiniciar App Service.
- **Persistencia híbrida de gestiones (`PATCH /api/v1/contratos/{id_contrato}/gestion`):** SQLite si se define `GESTIONES_DB_PATH` (ej. `/home/data/gestiones.db` en Azure) o memoria RAM como fallback automático.
- **Speech personalizado con IA y guardrails (`POST /api/v1/contratos/{id_contrato}/speech-ia`, `speech_llm.py`):** genera guiones personalizados usando únicamente `urllib.request` (sin dependencias extra en `requirements.txt`), compatible con `DEEPSEEK_API_KEY` (`DEEPSEEK_MODEL=deepseek-chat`), `GEMINI_API_KEY` (`GEMINI_MODEL=gemini-2.5-flash`) u `OPENAI_API_KEY` (`OPENAI_MODEL=gpt-4o-mini`), nunca envía PII ni coordenadas y cuenta con fallback determinístico seguro.

## Arranque local
```bash
pip install -r requirements.txt
# Define DEMO_USER, DEMO_PASSWORD y DEMO_SECRET_TOKEN en tu entorno
uvicorn app.backend.main:app --host 0.0.0.0 --port 8000 --reload
```

## Comando de inicio en Azure App Service
```bash
python -m uvicorn app.backend.main:app --host 0.0.0.0 --port 8000
```
