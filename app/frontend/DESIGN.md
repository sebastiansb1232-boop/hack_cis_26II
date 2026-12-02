# Decisiones de Diseño Frontend — Gosti (`app/frontend/`)

Este documento registra las decisiones visuales, de arquitectura y de experiencia de usuario (UX) implementadas para **Gosti** (El Dorado y Asociados · Reto Millennium, HACK[CIS] UNI 2026).

---

## 1. Identidad visual y activos de marca
- **Nombre visible:** **Gosti** (*«Inteligencia preventiva» · «Anticipa el riesgo. Acompaña a tiempo.»*).
- **Paleta dual Claro / Oscuro (`src/styles/tokens.css`):**
  - **Tema Claro (`:root`):** Azul principal `#2563EB`, Celeste `#38BDF8`, Fondo celeste `#EFF6FF`, Azul profundo `#0F172A`, Fondo operativo `#F6F9FC`, Superficie tarjetas `#FFFFFF`, Bordes `#E2E8F0`.
  - **Tema Oscuro (`:root[data-theme="dark"]`):** Azul `#3B82F6`, Celeste `#38BDF8`, Fondo operativo `#080E1A`, Superficie tarjetas `#0F172A`, Superficie sutil `#162033`, Bordes `#233046`, texto principal `#F1F5F9` y secundario `#CBD5E1` con contraste WCAG AA.
  - **Alternancia sin parpadeo (anti-FOUC):** `index.html` lee `localStorage("gosti_theme")` (o `prefers-color-scheme: dark` por defecto) antes de hidratar React; el usuario puede alternar entre **Claro** y **Oscuro** desde el acceso (`LoginView`), la barra superior (`Layout`) y `Mi perfil` (`PerfilView`).
  - Colores semánticos (rojo, ámbar, verde, gris) reservados exclusivamente para estados reales de riesgo, fricción vial, protección o cobertura.
- **Mascotas oficiales (sin recuadros ni bordes):**
  - **Versión SVG 1:1 (`public/gosti-mascot.svg`):** convertida directamente desde `assets/Ícono pixelado de criatura azul sonriente.png` (`556×579`, `56` rectángulos con `shape-rendering="crispEdges"` y fondo 100% transparente en paleta `#4191FE` / `#1751D9` / `#0D2163`) para favicon, navbar, sidebar y pantalla de Login.
  - **Versión HD (`public/gosti-hero.png`):** recortada con transparencia limpia desde `assets/Fantasmita azul saludando.png` (`918×918`) para el hero principal (`#inicio`) y acompañantes laterales alternados (`#como-funciona` izquierda y `#privacidad` derecha) de la Landing Page.
  - **Versión Auto Pixel Art (`public/gosti-car.svg` + `src/components/GostiCarSprite.tsx`):** grilla vectorial `78×35` (`viewBox="-14 -2 78 35"`, `shape-rendering="crispEdges"`) que integra el sprite exacto de `gosti-mascot.svg` dentro de un descapotable pixel art limpio (sin alerón, con llantas a ras del footer) en paleta slate/acero (`#475569` / `#334155` / `#94A3B8`) con humo de escape animado, luz trasera de freno reactiva y líneas de viento para el recorrido del footer en `#cierre`.

---

## 2. Landing Page pública (`LandingView.tsx` + `FlickerGrid.tsx`)
- **Privacidad antes del login:** la Landing Page es 100% informativa y **no** realiza peticiones a `/api/v1/resumen` ni `/api/v1/alertas` hasta que el usuario inicia sesión.
- **Estética oscura y foco por sección (`#inicio`, `#como-funciona`, `#privacidad`, `#cierre`):**
  - El hero ocupa `100dvh` (fallback `100vh`) en la carga inicial para cubrir de extremo a extremo sin huecos por barras dinámicas en móvil.
  - **Scrollspy lateral derecho y navbar sincronizados:** determinan la sección activa por posición de scroll (incluyendo detección exacta de fin de página para `#cierre`), con márgenes laterales seguros (`144px` en escritorio) para evitar cualquier solape con las tarjetas o con el scrollspy.
  - **Regla de un solo Gosti visible:** nunca coexisten dos Gostis activos en pantalla; en `#inicio` aparece el Gosti central (que se eleva y desvanece suavemente al salir), en `#como-funciona` el Gosti lateral izquierdo, en `#privacidad` el Gosti lateral derecho (patrón alternado "viene y va", oculto en `<= 1240px`), y en el cierre (`#cierre`, «Anticipa el riesgo. Acompaña a tiempo.») únicamente `GostiCarSprite` rodando a ras del footer (`156×70` —escala exacta 2×— en pista de `92px`, tanto en escritorio como en móvil) con llantas sincronizadas (`gostiWheelSpin`), humo de escape, luz de freno reactiva y líneas de viento que se detienen al frenar para pensar (`"..."`, `gostiPatrol`, alineado a `--landing-px`). Navbar simplificado con un único botón **`Iniciar sesión`**.
  - **Estela fantasmal proporcional (`FlickerGrid` + halo radial):** `FlickerGrid` (`canvas`) y `.landing-glow` permanecen fijos al viewport (`100%`) y `syncTrailToActiveGosti` actualiza `--gosti-x`, `--gosti-y` y `--gosti-r` solo cuando cambian (fijando `--gosti-r: 0px` si el acompañante está oculto en móvil/tablet). `FlickerGrid` repinta al redimensionar y cada `90ms` (sin loop bajo `prefers-reduced-motion: reduce`).
  - **Lazy reveal y flujo móvil de extremo a extremo:** las tarjetas entran desde los costados/abajo (`IntersectionObserver`, vertical en `<= 820px`) respetando `prefers-reduced-motion: reduce`; `.landing-page` usa `overflow-x: clip` y `--landing-px` (`24px` → `20px` → `16px`), conservando `min-height: 76vh` en `.landing-section-full` y el desvanecimiento `.is-dimmed` (`opacity: 0.06`) en todas las resoluciones para mantener la separación y transición suave entre secciones.
  - **Footer:** fondo plano sólido (`#060B14`) de extremo a extremo con `env(safe-area-inset-bottom)`, créditos completos a **El Dorado y Asociados · HACK[CIS] UNI 2026 · Reto Millennium**, barra horizontal en escritorio y apilado centrado (`.landing-footer-brand` + `.landing-footer-meta`) en móvil.

---

## 3. Login obligatorio (`LoginView.tsx` + `api/client.ts`)
- Cabecera centrada (`.login-brand`) con `gosti-mascot.svg`, descriptor y frase de marca.
- Autenticación Bearer estricta vía `POST /api/v1/auth/login` (`sessionStorage`), auto-logout ante `401` y manejo limpio de `AbortError` en React `StrictMode` para evitar falsos errores de conexión.

---

## 4. Consola operativa jerárquica (`Layout.tsx`, `AgendaView.tsx`, `ClientActionRail.tsx`, `CarteraView.tsx`, `ResumenView.tsx`, `AyudaView.tsx`, `PerfilView.tsx`)
- **Estructura SaaS clara en 2 partes de ancho completo:**
  - **Izquierda (`220px`, sticky):** sidebar blanco agrupado en **Operación** (`Agenda de trabajo`, `Cartera de contratos`, `Resumen de cartera`) y **Soporte y cuenta** (`Guía de uso`, `Mi perfil`), más botón `Salir` fijo al pie. En móvil (`<= 720px`) la barra superior reorganiza marca + salida en fila 1 y las 5 pestañas en fila 2 con ajuste flexible sin desborde horizontal. Cambio de sección reinicia el scroll a `y = 0`.
  - **Parte 1 en `AgendaView.tsx` (100% ancho):** 3 bandejas mutuamente excluyentes en `.triage-strip` (`Por gestionar`, `Para luego`, `Protegidos`), barra única de filtros combinables (`.filters-bar`: `Carril`, `Canal`, `Franja`, toggle `Solo alerta GPS`, `Orden` y `Limpiar`) + enlace discreto `¿Cómo se prioriza?` hacia `Guía de uso`, y tabla priorizada con encabezado fijo (`.agenda-table-scroll`, `max-height: 330px`), puntos semánticos por carril, insignias de `Alerta GPS` y Semáforo de Contactabilidad (`Baja fricción` / `Alta fricción` / `Sin ventana GPS`) y numeración tabular (`.tabular-nums`).
  - **Parte 2 debajo de la cola (`ClientActionRail.tsx`, 100% ancho en 2 columnas):** cabecera azul horizontal (`EXPEDIENTE ACTIVO · ACCIÓN RECOMENDADA`, riesgo `%`, contrato/unidad) + selector segmentado de 3 pestañas y botón **`Guardar para luego`** (persistido en `localStorage`):
    1. **`Gestionar` (2 columnas):** *Guía de contacto y speech sugerido* a la izquierda (canal recomendado, franja histórica, tono, día habitual de pago, **Enfoque de contacto efectivo (evitar fatiga de cobranza)** y speech/guion copiable) y *Registrar gestión* a la derecha (`Estado`, `Opción de rescate` sin truncar, `Gestor` prellenado desde el perfil, `Nota breve`, `Guardar gestión` vía `PATCH /api/v1/contratos/{id}/gestion`).
    2. **`Actividad y Mapa` (2 columnas `.detail-2col-map`):** *Recorrido histórico* OpenStreetMap (`height: 290px`, carga automática bajo demanda `?incluir_trayecto=true&dias=7|14`) a la izquierda y *Pulso operativo (`7d` vs. `30d`)* + *Semáforo Anti-Ghosting* a la derecha.
    3. **`CRM y Motivos` (2 columnas `.detail-2col`):** `motivos_negocio` y eventos de salud traducidos a la izquierda, y *Guía CRM Millennium* con etiqueta obligatoria **`Verificar elegibilidad en CRM interno`** a la derecha.
  - **`AyudaView.tsx` (`Guía de uso`), `ConsoleTourOverlay.tsx` (`Tour guiado`), `PerfilView.tsx` (`Mi perfil`) e `InfoTooltip.tsx` (`(i)`):** las explicaciones secundarias de carriles, arquetipos, Escudo y métricas se muestran bajo demanda en tarjetas emergentes accesibles (`hover`/`focus`/clic + `Escape`, conectadas por `aria-describedby`) mediante el botón `(i)`. El recorrido visual se presenta como un **tour interactivo superpuesto (`ConsoleTourOverlay.tsx`)** con foco iluminado (spotlight) sobre los 5 bloques reales de la consola (`sidebar`, `topbar`, `bandejas`, `cola`, `expediente`): es obligatorio en la primera visita e incluye una casilla persistida en `localStorage` (`gosti_console_tour_v1`) para mostrarlo en la próxima visita o bloquearlo, pudiendo relanzarse manualmente desde `Agenda`, `Guía de uso` o `Mi perfil`. `AyudaView.tsx` conserva únicamente la referencia operativa de carriles, Semáforo de Contactabilidad, privacidad Ley N.° 29733 y glosario RPC.
  - **Accesibilidad WCAG 2.2 AA:** skip links (`#contenido-principal` / `#main-content`), landmarks únicos, contraste reforzado en badges/textos atenuados, anillos `:focus-visible` globales, toggle de visibilidad de contraseña, navegación completa por teclado en tablas y modal (`Escape` + retorno de foco), áreas táctiles mínimas de `44px` en móvil y soporte completo de `prefers-reduced-motion`.
  - **`CarteraView.tsx` y `ResumenView.tsx`:** tarjetas de carriles con bordes superiores semánticos (`#DC2626`, `#D97706`, `#4F46E5`) y barras proporcionales; tablero ejecutivo en `Resumen` con fila de veredicto (`4 KPIs`), barra apilada de carriles, gráfico SVG comparativo del hallazgo `2.5x`, barras de validación temporal (`Solo Pagos`) y desglose del Escudo Anti-Fricción.
- **Mapa histórico OpenStreetMap (`HistoricalRouteMap.tsx`):**
  - Se carga **únicamente bajo demanda** para la unidad seleccionada (`?incluir_trayecto=true&dias=7|14`) al abrir **`Actividad y Mapa`** o cambiar de unidad dentro de esa pestaña.
  - Dibuja segmentos continuos y post-silencio por separado, paradas y eventos (`zone_in`, `zone_out`), sin direcciones ni coordenadas textuales, y sin mapa global de flota.
- **Integridad de datos (`null` vs. `0`):**
  - `estado_gps === "SIN_SENAL"` muestra **`Sin señal GPS. No asumir inactividad`**.
  - Métricas GPS en `null` muestran **`Pendiente de ingesta GPS`** (nunca `0`).
