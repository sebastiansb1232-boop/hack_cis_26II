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

## 4. Consola operativa jerárquica (`Layout.tsx`, `AgendaView.tsx`, `ClientActionRail.tsx`, `CarteraView.tsx`, `ResumenView.tsx`)
- **Estructura SaaS clara y jerarquizada:**
  - **Izquierda (`220px`, sticky):** sidebar blanco con navegación principal (`Agenda de trabajo`, `Cartera de contratos`, `Resumen de cartera`) y botón `Salir` fijo al pie. En móvil (`<= 720px`) la barra superior reorganiza marca + salida en fila 1 y las 3 pestañas en grilla sin desborde horizontal. Cambio de sección reinicia el scroll a `y = 0`.
  - **Centro en `AgendaView.tsx`:** barra de triage compacta de 4 accesos (`.triage-strip`: `Prioridad alta`, `Solo alerta GPS`, `Solo WhatsApp`, `Escudo`) + fila única de filtros combinables (`.filters-bar`) + tabla priorizada con puntos semánticos por carril y numeración tabular (`.tabular-nums`) completamente visible sobre el pliegue (`6–7` filas en `1280×800`).
  - **Derecha (`380px`, sticky — `ClientActionRail.tsx`):** tarjeta azul protagonista (`ACCIÓN RECOMENDADA` + riesgo `%`) seguida de selector segmentado de 3 pestañas:
    1. **`Gestionar` (por defecto, visible sobre el pliegue):** guion de WhatsApp copiable en 1 clic y formulario compacto (`Estado`, `Opción de rescate`, `Gestor`, `Nota breve`, `Guardar gestión` vía `PATCH /api/v1/contratos/{id}/gestion`).
    2. **`Actividad y Mapa`:** carga bajo demanda automáticamente el trayecto de la unidad seleccionada (`?incluir_trayecto=true&dias=7|14`) mostrando el mapa histórico OpenStreetMap (`HistoricalRouteMap.tsx`), línea de tiempo de segmentos/eventos, pulso operativo (`7d` vs. `30d` en SVG) y Semáforo Anti-Ghosting.
    3. **`CRM y Motivos`:** `motivos_negocio`, eventos de salud traducidos, oferta de resiliencia y guía CRM con etiqueta obligatoria **`Verificar elegibilidad en CRM interno`**.
  - **`CarteraView.tsx` y `ResumenView.tsx`:** tarjetas de carriles con bordes superiores semánticos (`#DC2626`, `#D97706`, `#4F46E5`) y barras proporcionales; tablero ejecutivo en `Resumen` con fila de veredicto (`4 KPIs`), barra apilada de carriles, gráfico SVG comparativo del hallazgo `2.5x`, barras de validación temporal (`Solo Pagos`) y desglose del Escudo Anti-Fricción.
- **Mapa histórico OpenStreetMap (`HistoricalRouteMap.tsx`):**
  - Se carga **únicamente bajo demanda** para la unidad seleccionada (`?incluir_trayecto=true&dias=7|14`) al abrir **`Actividad y Mapa`** o cambiar de unidad dentro de esa pestaña.
  - Dibuja segmentos continuos y post-silencio por separado, paradas y eventos (`zone_in`, `zone_out`), sin direcciones ni coordenadas textuales, y sin mapa global de flota.
- **Integridad de datos (`null` vs. `0`):**
  - `estado_gps === "SIN_SENAL"` muestra **`Sin señal GPS. No asumir inactividad`**.
  - Métricas GPS en `null` muestran **`Pendiente de ingesta GPS`** (nunca `0`).
