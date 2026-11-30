<div align="center">
  <img src="app/frontend/public/gosti-hero.png" alt="Gosti — Mascota oficial" width="124" />

  <h1>Gosti</h1>
  <p>
    <strong>Inteligencia preventiva para cobranzas y gestión de activos</strong><br />
    <em>«Anticipa el riesgo. Acompaña a tiempo.»</em>
  </p>

  <p>
    Solución de <strong>El Dorado y Asociados</strong> para <strong>Millennium</strong> ·
    <strong>HACK[CIS] UNI 2026</strong> · Reto <em>«Del volante a la cuota»</em>
  </p>

  <p>
    <img src="https://img.shields.io/badge/HACK%5BCIS%5D_UNI-2026-0F172A?style=for-the-badge&logo=sparkles&logoColor=38BDF8" alt="HACK[CIS] UNI 2026" />
    <img src="https://img.shields.io/badge/Spec-v1.7-2563EB?style=for-the-badge" alt="Spec v1.7" />
    <img src="https://img.shields.io/badge/Privacidad-Ley_29733-0EA5E9?style=for-the-badge&logo=shield&logoColor=white" alt="Ley 29733" />
  </p>

  <p>
    <a href="#-inicio-rápido">Inicio rápido</a> ·
    <a href="#-stack-tecnológico">Stack</a> ·
    <a href="#-estructura-del-repositorio">Estructura</a> ·
    <a href="AGENTS.md">AGENTS.md</a> ·
    <a href="app/frontend/DESIGN.md">DESIGN.md</a>
  </p>
</div>

---

## ✨ Qué resuelve Gosti

| Capacidad | Descripción |
| :--- | :--- |
| **Priorización preventiva (Top 20%)** | Combina historial de pagos y telemetría GPS al corte para detectar contratos en riesgo antes de superar los 7 días de atraso. |
| **Semáforo Anti-Ghosting & 3 Carriles** | Separa salud del activo, estrés de flujo y telemetría. Sugiere la franja histórica con menor fricción vial y el guion adecuado de contacto. |
| **Escudo Anti-Fricción** | Protege cuotas prepagadas y fallas técnicas GPS al día para evitar contactos innecesarios que desgasten la relación con el conductor. |
| **Privacidad por diseño** | Autenticación Bearer obligatoria (`/api/v1/*`), cero coordenadas o direcciones en listados y mapa histórico bajo demanda solo para la unidad seleccionada. |

---

## 🛠️ Stack tecnológico

<div align="center">

**Frontend**  
<img src="https://img.shields.io/badge/React_18-0F172A?style=flat-square&logo=react&logoColor=38BDF8" alt="React 18" />
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
<img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
<img src="https://img.shields.io/badge/Leaflet-199900?style=flat-square&logo=leaflet&logoColor=white" alt="Leaflet" />
<img src="https://img.shields.io/badge/Lucide_Icons-0F172A?style=flat-square&logo=lucide&logoColor=38BDF8" alt="Lucide Icons" />

**Backend & API**  
<img src="https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python" />
<img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
<img src="https://img.shields.io/badge/Uvicorn-2563EB?style=flat-square&logo=gunicorn&logoColor=white" alt="Uvicorn" />
<img src="https://img.shields.io/badge/Node.js_(Mock_API)-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js" />

**Data & ML**  
<img src="https://img.shields.io/badge/LightGBM-02569B?style=flat-square&logo=python&logoColor=white" alt="LightGBM" />
<img src="https://img.shields.io/badge/SHAP-0F172A?style=flat-square&logo=scikitlearn&logoColor=38BDF8" alt="SHAP" />
<img src="https://img.shields.io/badge/Pytest-0A9EDC?style=flat-square&logo=pytest&logoColor=white" alt="Pytest" />

</div>

---

## 📁 Estructura del repositorio

| Ruta | Propósito |
| :--- | :--- |
| [`app/frontend/`](app/frontend) | Aplicación web Gosti (React + TypeScript + Vite), `dev-mock-server.mjs` y [`DESIGN.md`](app/frontend/DESIGN.md) |
| [`app/backend/`](app/backend) | Servicio FastAPI v1.7 (Auth Bearer + `/api/v1/*` sobre `data/serving/` o `mocks/`) |
| [`ml/`](ml) | Pipeline batch Data & ML (limpieza Excel, features pagos/GPS, LightGBM, SHAP, triage) |
| [`mocks/`](mocks) | Contratos JSON sintéticos para desarrollo y demo sin datos reales |
| [`config/`](config) | Reglas de cobranza y guiones (`reglas_cobranza.json`) |
| [`docs/`](docs) | Documentación técnica y arquitectura **v1.7** (fuente de verdad) |
| [`scripts/`](scripts) | Descarga batch controlada desde Millennium Tracker API v1 |
| [`tests/`](tests) | Pruebas unitarias y de pipeline ML (`pytest`) |
| `data/` · `outputs/` | Datos locales, Parquet y salidas privadas (**ignorados en Git**) |
| `api/` · `web/` · `explorer/` | Carpetas heredadas del esqueleto inicial `v0.1.0` |

---

## 🚀 Inicio rápido

> En Windows usar `npm.cmd` / `npx.cmd` si PowerShell restringe scripts `.ps1`.

```powershell
# Terminal 1 — Mock API local con Auth Bearer (puerto 8000)
cd app\frontend
node dev-mock-server.mjs

# Terminal 2 — Frontend Gosti (puerto 5173, usuario dev: demo / demo)
cd app\frontend
npm.cmd install
npm.cmd run dev
```

<details>
<summary><strong>Verificación de build y pruebas</strong></summary>

```powershell
# TypeScript y build de producción
cd app\frontend
npx.cmd tsc --noEmit
npm.cmd run build
```

</details>

---

## 🔒 Privacidad (Ley N.° 29733) y guías operativas

- Nunca subir `data/`, `outputs/`, `.env`, `*.xlsx`, `*.parquet` ni claves (`X_API_KEY`) al repositorio.
- Cero llamadas en vivo a Millennium Tracker desde la web; el backend lee únicamente caché procesada.
- Antes de usar datos reales en la nube (Render / Azure), confirmar por escrito con los organizadores los servicios autorizados.

<details>
<summary><strong>Descarga batch, esqueleto v0.1.0 y notas de despliegue (Render / Azure)</strong></summary>

### Descargar datos del reto
Límite compartido de 240 peticiones/min. El script pausa 0.6 s entre llamadas y reintenta con espera creciente (`429`/`5xx`).
```bash
export X_API_KEY="tu_clave"
export API_URL_BASE="https://URL-DEL-RETO"
python scripts/descargar.py /RUTA salida.json   # guarda en data/salida.json
```

### Esqueleto inicial (`api/` + `web/`)
```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r api/requirements.txt
cd api && uvicorn main:app --reload                 # http://localhost:8000/docs
```
```bash
cd web && python -m http.server 5500                # http://localhost:5500
```

### Despliegue en Render / Azure
- **Render:** **New → Blueprint** usando `render.yaml` (`cobranzas-api` + `cobranzas-web`). Configurar `X_API_KEY` y `ALLOWED_ORIGINS` en el panel (nunca en el repo).
- **Azure:** Usar Azure para procesamiento con datos reales y almacenamiento privado si está autorizado (`uvicorn main:app --host 0.0.0.0 --port 8000`).

</details>

---

<div align="center">
  <sub>Hecho con 💙 por <strong>El Dorado y Asociados</strong> · HACK[CIS] UNI 2026</sub>
</div>
