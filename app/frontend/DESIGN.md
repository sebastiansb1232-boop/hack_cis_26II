# Decisiones de Diseño Frontend — Gosti (`app/frontend/`)

Este documento registra las decisiones visuales, de arquitectura y de experiencia de usuario (UX) implementadas para **Gosti** (El Dorado y Asociados · Reto Millennium, HACK[CIS] UNI 2026).

---

## 1. Identidad visual y activos de marca
- **Nombre visible:** **Gosti** (*«Inteligencia preventiva» · «Anticipa el riesgo. Acompaña a tiempo.»*).
- **Paleta oficial (`src/styles/tokens.css`):**
  - Azul principal `#2563EB`, Celeste `#38BDF8`, Fondo celeste `#EFF6FF`, Azul profundo `#0F172A`, Fondo operativo `#F6F9FC`, Blanco `#FFFFFF`, Bordes `#E2E8F0`.
  - Colores semánticos (rojo, ámbar, verde, gris) reservados exclusivamente para estados reales de riesgo, fricción vial, protección o cobertura.
- **Mascotas oficiales (sin recuadros ni bordes):**
  - **Versión SVG 1:1 (`public/gosti-mascot.svg`):** convertida directamente desde `assets/Fantasma azul pixelado amigable.png` a una grilla vectorial `19×20` (`90` rectángulos con `shape-rendering="crispEdges"`) para favicon, navbar, sidebar y pantalla de Login.
  - **Versión Auto Pixel Art (`public/gosti-car.svg` + `src/components/GostiCarSprite.tsx`):** grilla vectorial `67×33` (`shape-rendering="crispEdges"`) que integra el sprite exacto de `gosti-mascot.svg` dentro de un descapotable pixel art en paleta slate/acero (`#475569` / `#334155` / `#94A3B8`) para el recorrido del footer en `#privacidad`.
  - **Versión HD (`public/gosti-hero.png`):** recortada con transparencia limpia desde `assets/Fantasmita azul saludando.png` (`918×918`) para el hero principal y acompañante lateral de la Landing Page.

---

## 2. Landing Page pública (`LandingView.tsx` + `FlickerGrid.tsx`)
- **Privacidad antes del login:** la Landing Page es 100% informativa y **no** realiza peticiones a `/api/v1/resumen` ni `/api/v1/alertas` hasta que el usuario inicia sesión.
- **Estética oscura y foco por sección (`#inicio`, `#como-funciona`, `#privacidad`):**
  - El hero ocupa `100dvh` (fallback `100vh`) en la carga inicial para cubrir de extremo a extremo sin huecos por barras dinámicas en móvil.
  - **Scrollspy lateral derecho y navbar sincronizados:** determinan la sección activa por posición de scroll (incluyendo detección exacta de fin de página para `#privacidad`), con márgenes laterales seguros (`144px` en escritorio) para evitar cualquier solape con las tarjetas.
  - **Regla de un solo Gosti visible:** nunca coexisten dos Gostis activos en pantalla; en `#inicio` aparece el Gosti central (que se eleva y desvanece suavemente al salir), en `#como-funciona` el Gosti lateral izquierdo (oculto en `<= 1240px`), y en `#privacidad` únicamente `GostiCarSprite` rodando sobre el borde del footer (`134×66` —escala exacta 2×— en pista de `92px`, tanto en escritorio como en móvil) con llantas sincronizadas (`gostiWheelSpin`) que se detienen al frenar para pensar (`"..."`, `gostiPatrol`, alineado a `--landing-px`). Navbar simplificado con un único botón **`Iniciar sesión`**.
  - **Estela fantasmal proporcional (`FlickerGrid` + halo radial):** `FlickerGrid` (`canvas`) y `.landing-glow` permanecen fijos al viewport (`100%`) y `syncTrailToActiveGosti` actualiza `--gosti-x`, `--gosti-y` y `--gosti-r` solo cuando cambian (fijando `--gosti-r: 0px` si el acompañante está oculto en móvil/tablet). `FlickerGrid` repinta al redimensionar y cada `90ms` (sin loop bajo `prefers-reduced-motion: reduce`).
  - **Lazy reveal y flujo móvil de extremo a extremo:** las tarjetas entran desde los costados/abajo (`IntersectionObserver`, vertical en `<= 820px`) respetando `prefers-reduced-motion: reduce`; `.landing-page` usa `overflow-x: clip` y `--landing-px` (`24px` → `20px` → `16px`), conservando `min-height: 76vh` en `.landing-section-full` y el desvanecimiento `.is-dimmed` (`opacity: 0.06`) en todas las resoluciones para mantener la separación y transición suave entre secciones.
  - **Footer:** fondo plano sólido (`#060B14`) de extremo a extremo con `env(safe-area-inset-bottom)`, créditos completos a **El Dorado y Asociados · HACK[CIS] UNI 2026 · Reto Millennium**, barra horizontal en escritorio y apilado centrado (`.landing-footer-brand` + `.landing-footer-meta`) en móvil.

---

## 3. Login obligatorio (`LoginView.tsx` + `api/client.ts`)
- Cabecera centrada (`.login-brand`) con `gosti-mascot.svg`, descriptor y frase de marca.
- Autenticación Bearer estricta vía `POST /api/v1/auth/login` (`sessionStorage`), auto-logout ante `401` y manejo limpio de `AbortError` en React `StrictMode` para evitar falsos errores de conexión.

---

## 4. Consola operativa de 3 columnas (`Layout.tsx`, `AgendaView.tsx`, `ClientVisualStage.tsx`, `ClientActionRail.tsx`)
- **Estructura SaaS clara:**
  - **Izquierda (`220px`, sticky):** sidebar blanco con navegación principal (`Agenda de trabajo`, `Cartera de contratos`, `Resumen de cartera`) y botón `Salir` fijo al pie.
  - **Centro:** 3 KPI cards arriba + **Escenario visual del cliente seleccionado** (2 tarjetas lado a lado: actividad operativa/recorrido histórico + anillo de riesgo y Semáforo Anti-Ghosting) + lista compacta de 6 columnas en escritorio (tarjetas en móvil).
  - **Derecha (`340px`, sticky):** tarjeta azul protagonista de Gosti, 3 `motivos_negocio`, guía CRM con etiqueta obligatoria **`Verificar elegibilidad en CRM interno`**, guion de WhatsApp copiable en 1 clic y formulario inline de registro en memoria (`PATCH /api/v1/contratos/{id}/gestion`) con confirmación previa.
- **Mapa histórico OpenStreetMap (`HistoricalRouteMap.tsx`):**
  - Se carga **únicamente bajo demanda** para la unidad seleccionada (`?incluir_trayecto=true&dias=7|14`) dentro de **«Ver recorrido histórico»**.
  - Dibuja segmentos continuos y post-silencio por separado, paradas y eventos (`zone_in`, `zone_out`), sin direcciones ni coordenadas textuales, y sin mapa global de flota.
- **Integridad de datos (`null` vs. `0`):**
  - `estado_gps === "SIN_SENAL"` muestra **`Sin señal GPS. No asumir inactividad`**.
  - Métricas GPS en `null` muestran **`Pendiente de ingesta GPS`** (nunca `0`).
