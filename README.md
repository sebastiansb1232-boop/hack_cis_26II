<p align="center">
  <img src="app/frontend/public/gosti-mascot.svg" alt="Gosti" width="84" />
</p>

# Gosti — Inteligencia preventiva para cobranzas (Reto "Del volante a la cuota")

Solución de **El Dorado y Asociados** para **Millennium** (**HACK[CIS] UNI 2026**).
Consulta [AGENTS.md](AGENTS.md) y `docs/` (especificación congelada **v1.7**) como fuentes de verdad del proyecto.

## Estructura principal del repositorio

```text
app/
  frontend/    Frontend Gosti (React + TypeScript + Vite) + dev-mock-server.mjs + DESIGN.md
  backend/     Espacio para el backend FastAPI v1.7 (/api/v1/* con Bearer obligatorio)
ml/            Pipeline batch Data & ML (LightGBM, SHAP, 3 Carriles, Escudo)
mocks/         JSON sintéticos de contrato (sin datos reales)
config/        Reglas de cobranza y guiones
docs/          Documentación técnica y arquitectura v1.7 (fuente de verdad)
scripts/       Descarga batch controlada desde Millennium Tracker API v1
tests/         Tests del pipeline ML
data/          Datos locales/privados (ignorados por git)
api/, web/, explorer/   Carpetas heredadas del esqueleto inicial
```

## Levantar Frontend Gosti en local (con Mock API)

```powershell
# Terminal 1
cd app\frontend
node dev-mock-server.mjs

# Terminal 2 (en Windows usar npm.cmd / npx.cmd)
cd app\frontend
npm.cmd install
npm.cmd run dev        # http://127.0.0.1:5173 (usuario dev: demo / demo)
```

---
*(Notas heredadas del esqueleto inicial abajo)*

## ⚠️ Datos confidenciales (Ley 29733)
- NO subas datos reales ni claves al repositorio. `data/` y `.env` están en `.gitignore`.
- La clave `X_API_KEY` solo va en variables de entorno.
- **Antes de usar datos reales en Render/Azure, pide confirmación escrita a los organizadores sobre qué servicios están permitidos.** Mientras tanto, solo datos de ejemplo en la nube.

## Probar en local
```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r api/requirements.txt
cd api && uvicorn main:app --reload                    # http://localhost:8000/docs
```
En otra terminal, sirve el frontend:
```bash
cd web && python -m http.server 5500                   # http://localhost:5500
```
`web/config.js` apunta a `http://localhost:8000` por defecto.

## Endpoints
- `GET /alertas?producto=&riesgo=alto|medio|bajo&estado=&pagina=1&por_pagina=20` (ordenado por probabilidad)
- `GET /contrato/{id}` (detalle, señales, recorrido ilustrativo)
- `POST /estado` con `{"id":"C1000","estado":"contactado"}` (`pendiente|contactado|resuelto`; en memoria)

## Descargar datos del reto
Límite: 240 peticiones/min compartido. El script pausa 0.6 s entre llamadas y reintenta con espera creciente (429/5xx).
```bash
export X_API_KEY="tu_clave"
export API_URL_BASE="https://URL-DEL-RETO"
python scripts/descargar.py /RUTA salida.json         # guarda en data/salida.json
```

## Cambiar a las predicciones reales
Edita `cargar()` en `api/datos.py` para leer `data/predicciones.csv` (hay un ejemplo comentado). En local funciona directo; en la nube solo si los organizadores autorizan el servicio.

## Despliegue en Render
1. Sube el repo a GitHub (revisa `git status`: no debe aparecer `data/` ni `.env`).
2. Render → **New → Blueprint** → elige el repo. Lee `render.yaml` y crea:
   - `cobranzas-api` (Web Service, carpeta `api/`)
   - `cobranzas-web` (Static Site, carpeta `web/`)
3. Si pide `X_API_KEY`, pégala en el panel (nunca en el repo; la API de ejemplo no la necesita).
4. Copia la URL de la API (`https://cobranzas-api.onrender.com`) a `web/config.js`, haz push y se redespliega.
5. En `cobranzas-api` cambia `ALLOWED_ORIGINS` por la URL del sitio estático.
6. El plan gratis duerme con inactividad: abre `/salud` unos minutos antes de la demo.

## Azure
Usa Azure para lo que toque datos reales (modelo, almacenamiento privado) si está permitido. Alternativa: desplegar la API en Azure App Service con `uvicorn main:app --host 0.0.0.0 --port 8000` y dejar Render solo para el frontend.
