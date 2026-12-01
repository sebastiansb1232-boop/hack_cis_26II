# El Dorado y Asociados — Documento técnico y operativo consolidado

**HACK[CIS] UNI 2026 — Track Dorado: IA & Fintech**  
**Sponsor / Reto:** Millennium (*Del volante a la cuota*: anticipación de atrasos con telemetría GPS e historial de pagos)  
**Equipo:** El Dorado y Asociados  
**Construcción:** Sábado 28 de noviembre al miércoles 2 de diciembre de 2026 (4:00 p. m.) · **Gran Final:** Sábado 5 de diciembre de 2026  
**Versión:** 1.5 — Documento autocontenido · Despliegue Cloud Privado Autorizado + Login Obligatorio + Contrato Simplificado de Hackathon (30 de noviembre de 2026)

---

## 1. Resumen ejecutivo

El reto de Millennium busca anticipar qué contratos de leasing vehicular pasarán a tener **7 o más días de atraso en las próximas dos semanas**, combinando **telemetría GPS** con **historial de pagos**, y traducir cada alerta en una **gestión concreta para el equipo de cobranzas**.

Nuestra solución opera estrictamente sobre las **dos únicas fuentes de datos provistas por la hackathon**: (1) el archivo de cuotas y pagos al `2026-11-01` (`millennium-cuotas-y-pagos-1nov.xlsx` / CSV derivado) y (2) la **Integrations API v1** de Millennium Tracker (`GET /api/integrations/v1/code/{code}`).

A partir de estos insumos reales definimos tres principios de ejecución:

1. **El riesgo observable es operativo antes que financiero:** En los datos reales del Excel/CSV, la tasa de atraso $\ge 7$ días crece **2.5x** después del primer año de contrato (`10.25%` en cuotas 1–12 vs. `25.83%` en cuotas 53+) y dividir una cuota en $> 1$ pago multiplica el riesgo de la semana siguiente de `18.56%` a `46.55%`.
2. **Triage Anti-Ghosting compatible con los servicios vigentes de Millennium/Lizzo (sin simular integraciones externas):** Nuestro sistema **no** tiene acceso al CRM interno, App Lizzo ni al nivel de lealtad de cada cliente. Traduce las señales observables del Excel/CSV y la API GPS en **3 carriles de decisión** y sugiere al agente humano qué palanca comercial o de soporte **ya existente en Millennium/Lizzo** verificar en su CRM interno antes de contactar, evitando que el conductor deje de contestar (*ghosting*).
3. **Despliegue Cloud Privado autorizado y simple para hackathon:** Con autorización explícita del responsable de Millennium (consulta privada del 29/11/2026), el Excel y el caché procesado de la API se alojan en el **almacenamiento privado** del backend en la nube, protegidos detrás de **usuario y contraseña**, sin llamar a `millenniumtracker.com` en vivo desde la web y con compromiso de **eliminación total al cierre de la hackathon** (Ley N.° 29733).

### Decisiones de diseño consolidadas

| Dimensión | Decisión |
| :--- | :--- |
| **Fuentes de datos reales (únicas)** | Exclusivamente (1) `millennium-cuotas-y-pagos-1nov.xlsx` (o CSV) y (2) `Integrations API v1` (`GET /code/{code}`). Cero dependencias de APIs externas o bases internas no provistas. |
| **Propósito central** | Prioridad 1: CSV obligatorio con probabilidades calibradas y ranking preciso del Top 20% para las **984 cuotas** del 2–15 de noviembre. Prioridad 2: Consola **Triage Anti-Ghosting** en 3 carriles + Escudo Anti-Fricción + Hallazgo Bonus. |
| **Público objetivo** | **Usuario directo:** analistas y gestores de cobranzas de Millennium (operadores del CRM interno). **Decisor estratégico (Jurado):** líderes de Riesgos, Operaciones y Tecnología. *(El conductor es beneficiario indirecto).* |
| **Diferenciador clave** | **Triage Preventivo de 5 segundos ("Cero Tablas") + Agenda en Vivo:** calcula desde GPS y Excel/CSV la **Ventana de Baja Operación Vehicular (Seguridad Vial)** + día habitual de pago + selector **Llamada vs. WhatsApp 1-dígito**, **Resiliencia condicional al arquetipo**, **Escudo Anti-Fricción** (granularidad exacta cuota vs. contrato) y **guía de servicios Millennium/Lizzo a verificar en CRM**. |
| **Arquitectura y Cloud** | Batch ML al corte `2026-11-01` + Caché privada en Backend Cloud (FastAPI con login obligatorio y **3 endpoints core de datos**) + Frontend React/Next.js. Nunca se pinta un mapa de rutas con coordenadas exactas. |
| **Privacidad (Ley N.° 29733)** | Almacenamiento cloud estrictamente privado; cero datos, tokens o contraseñas en Git; demo web protegida con usuario y contraseña; descarte de `lat`, `lng` y `address` en ETL; borrado total de nube y copias locales al finalizar el evento. |

---

## 2. Condiciones oficiales de nube y frontera estricta de datos

### 2.1. Reglas aprobadas por Millennium para el backend en la nube (29/11/2026)

1. **Almacenamiento privado:** El Excel y los resultados cacheados de la API viven únicamente en el volumen/almacenamiento privado del backend (prohibido usar buckets públicos, bases de datos abiertas o enlaces directos de descarga).
2. **Cero secretos ni datos en el repositorio:** Ni el Excel, ni los dumps de la API, ni `X-API-Key`, ni las credenciales del login se suben a Git; todo entra por variables de entorno o archivos excluidos en `.gitignore`.
3. **Demo con usuario y contraseña obligatorios:** Si se despliega una demo en la nube, **todo acceso a datos** (Frontend y endpoints `/api/v1/*`) exige autenticación. Se comparte un usuario de prueba al jurado por canal privado de entrega; nadie puede ver datos solo con tener la URL.
4. **Eliminación al cierre:** Al terminar la hackathon se eliminan los datos de la nube y de cualquier copia local (Ley N.° 29733).

### 2.2. Qué datos SÍ tenemos y qué NO tenemos

| Qué SÍ tenemos (100% computable por el sistema) | Qué NO tenemos (el sistema NUNCA lo infiere ni simula) | Cómo lo resuelve nuestro diseño |
| :--- | :--- | :--- |
| **Excel/CSV de cuotas y pagos (10 columnas):** `Código de cliente`, `Código de unidad (API)`, `N° de cuota`, fechas esperadas/de pago, `N° de pagos`, días de atraso y `Comentario` (`Fraccionada`, `Refinanciada`). | Marca/producto del contrato (no sabemos si un `CLIxxxxx` es taxi **Lizzo** o moto **Lima Bikes**, ni producto A/B/C), montos de cuota en soles ni saldo pendiente parcial. | Todo cálculo y guion es **agnóstico a monto y marca**; no se estiman ahorros en soles ni se asume tipo de vehículo. |
| **Integrations API v1 (histórico `31 ago – 1 nov 2026`):** tramos `drive`/`stop`, velocidad, `Odómetro Total`, `Batería Ext`/`Int`, `Potencia Señal`, `Bloqueo`, y eventos (`stop_duration`, `offline_duration`, `unplugged`, `night_driving`, `Crash Detection`, `Bateria Baja`, `Error de Satelite`, `Posible Manipulacion`). | Streaming GPS en tiempo real, acceso al CRM de **Programa Lizzo+** (niveles Go/Top/Vip), historial de talleres en **App Lizzo**, base de multas o envío automático de WhatsApp. | El MVP corre en modo **batch al corte `2026-11-01`** con caché privada en el cloud. Los servicios reales de Millennium/Lizzo se muestran como **checklists sugeridos** (`requiere_verificacion_crm: true`) para que el gestor valide elegibilidad en su CRM antes de ofrecerlos. |

### 2.3. Acoplamiento operativo al ecosistema real de Millennium (vía guía al gestor humano)

| Señal real en Excel/CSV o Integrations API v1 | Servicio vigente de Millennium/Lizzo a verificar por el gestor en CRM | Propósito anti-ghosting |
| :--- | :--- | :--- |
| `Bateria Baja` / voltaje bajo en `Batería Ext` + pagos al día | **Asistencia Vial 365** (paso de corriente / soporte vial, si aplica al contrato). | El primer contacto ofrece ayuda concreta ante una falla observable, no cobranza dura. |
| `stop_duration` prolongado / caída $> 40\%$ de km con GPS activo + pagos al día | **Taller Mecánico / App Lizzo** o **Asistencia Médica 24h** (si el conductor reporta tema personal). | Destraba la causa que impide trabajar y evita que el conductor deje de contestar. |
| `Crash Detection` en el histórico reciente de `gps_eventos.parquet` | **Protocolo de Siniestros** y **congelamiento de beneficios por reparación** (verificar en CRM si ya fue reportado). *(La alerta en $< 6$ h es una extensión productiva en tiempo real, fuera del alcance batch del MVP).* | Evita cobrar a una unidad siniestrada y acompaña al conductor para no perder cobertura. |
| $> 1$ pago parcial o `Fraccionada` en Excel/CSV + horas normales en GPS | **Acuerdo fraccionado temprano** + verificar elegibilidad en beneficios de flujo (**Financiamiento de multas**, **descuentos GNV** y protección de nivel **Lizzo+**). | Atiende la estrechez de liquidez antes de que el acuerdo tardío supere los 7 días de atraso. |
| Atraso acumulado sostenido + caída persistente o `offline_duration` / `unplugged` | **Plan de recuperación formal** y, en casos inviables, informar la **Devolución Voluntaria sin saldo remanente**. | Reduce el incentivo al *ghosting* y a la desconexión del rastreador cuando el conductor teme una deuda impagable. |

---

## 3. Evidencia cuantitativa del problema y hallazgos clave (Excel/CSV al 1 nov)

El diagnóstico directo de `millennium-cuotas-y-pagos-1nov.xlsx` (498 clientes únicos, `5,457` filas totales: `4,473` históricas y `984` cuotas a predecir del 2–15 nov correspondientes a `492` clientes) demuestra cinco hechos verificados:

### 3.1. La Paradoja de la Antigüedad (Candidato directo al Hallazgo Bonus)
En cuotas observables (hasta 25 oct, `3,979` cuotas, excluyendo 24 refinanciadas), la tasa de atraso $\ge 7$ días **crece 2.5 veces con la antigüedad del contrato**:

| Tramo de antigüedad (`N° de cuota`) | Cuotas observables | Tasa de atraso $\ge 7$ días | Nuevos episodios (venía $< 7$ días) |
| :--- | ---: | ---: | ---: |
| **Cuotas 1–12** (0–3 meses) | 478 | **10.25%** | **5.88%** |
| **Cuotas 13–26** (3–6 meses) | 678 | **15.19%** | Intermedio |
| **Cuotas 27–52** (6–12 meses) | 1,166 | **21.36%** | Intermedio |
| **Cuotas 53+** ($> 12$ meses) | 1,603 | **25.83%** | **12.06%** (se duplica) |

* **Contraste obligatorio con la API GPS:** Al cruzar con `gps_tramos.parquet` y `gps_eventos.parquet`, Rol 2 verificará si el salto en cuotas `53+` se asocia a más `stop_duration`, `Bateria Baja`/`Batería Ext` o `Crash Detection`. Sea que el GPS confirme o refute desgaste mecánico, se presenta con rigor.

### 3.2. La señal temprana del "pago fragmentado"
* Completar una cuota en $> 1$ **pago parcial** en la semana $t-1$ (174 casos observables) eleva la probabilidad de atraso $\ge 7$ días en la semana siguiente de **18.56% a 46.55%** (**2.5x**).
* El **71.90%** de las cuotas `Fraccionada, completada` (121 observables) igual superan los 7 días de atraso (mediana: 12 días).

### 3.3. El 34.7% invisible (donde el GPS genera el uplift)
* En el conjunto observable, el **20.53%** de cuotas (excluyendo 24 refinanciadas; **21.14%** incluyéndolas) tuvo atraso $\ge 7$ días y el **47.39%** de la cartera (236 clientes) cayó en ese umbral al menos una vez.
* El **65.3%** de los atrasos $\ge 7$ días son persistentes, pero el **34.7%** (252 de 726 transiciones) son **episodios nuevos**, incluyendo un **8.5%** (62 casos) que venía estrictamente al día o adelantado ($\le 0$ días).

### 3.4. Concentración del Día Habitual de Pago
* Los vencimientos se distribuyen entre martes y sábado; en el **30.7%** de clientes con $\ge 4$ pagos, al menos el **60%** de sus liquidaciones ocurre el mismo día de la semana (mediana de concentración: **50%**), permitiendo contactar 24–48 h antes del día real de liquidación.

### 3.5. Granularidad exacta de cuotas prepagadas (2–15 de noviembre)
* Existen **14 cuotas ya pagadas por adelantado** en la ventana de evaluación (`2–15 nov`), correspondientes a **12 clientes únicos**:
  * **2 contratos con cobertura total (`2/2` cuotas prepagadas):** 100% blindados para toda la quincena (`PREPAGADO_TOTAL`).
  * **10 contratos con cobertura parcial (`1/2` cuota prepagada):** protegidos para la semana 45, pero **activos en evaluación para la semana 46** (`PREPAGADO_PARCIAL_SEM45`).
* **Regla estricta:** En `outputs/evaluacion_predicciones.csv` (984 filas) se fuerza probabilidad `0.0` **únicamente en las 14 filas prepagadas**, nunca en la segunda cuota impaga de los 10 clientes parciales.

---

## 4. Especificación de las 2 fuentes de datos y reglas de limpieza

### 4.1. Fuente 1 — Archivo de cuotas y pagos (`millennium-cuotas-y-pagos-1nov.xlsx` / CSV)
1. **Prepagos (`14` cuotas / `12` clientes):** Probabilidad `0.0` exacta por fila pagada; protección diferenciada (total vs. parcial) en el Escudo Anti-Fricción.
2. **Cuotas `Refinanciada` (`24` filas):** Por definición oficial, **no** se etiquetan como impagas al entrenar.
3. **Cuotas `Fraccionada` (`246` filas: `123` completadas, `123` en curso):** Señal fuerte de estrés de flujo (`ESTRES_FLUJO`).
4. **Tipos mixtos:** Limpiar strings (`"Sin pagos al 1 nov"`, `"No completada al 1 nov"`, `"No aplica"`) antes de calcular lags.

### 4.2. Fuente 2 — Integrations API v1 (`millenniumtracker.com`)
* **Base URL y endpoint:** `GET https://millenniumtracker.com/api/integrations/v1/code/{code}` con `from` y `to` en ISO-8601 y header `X-API-Key`.
* **Regla anti-429:** **Nunca** consultar `millenniumtracker.com` en vivo al hacer clic en el frontend. Descargar una sola vez en batch (30–40 req/min, respetando `Retry-After` en `429`, ventanas de 14 días ante `422 range_too_large` y paginación `limit=2000` + `hasMore`) y cachear en el almacenamiento privado del backend.
* **Zonas horarias (crítico para anti-leakage):** `historial.items[].positions[].t` está en **`America/Lima` (UTC-5)**, mientras que `eventos.items[].time`, `desde` y `hasta` están en **`UTC`**. Todo se normaliza a `America/Lima` antes de cortar en `2026-11-01 23:59:59-05:00`.
* **Sensores y unidades:** Descartar `Encendido` (`ignition` no confiable); medir actividad real con `status == "drive"`, `Movimiento == "ON"` y velocidad `s > 0` (`positions[].s` es string). Parsear unidades en `Odómetro Total` (`"628 km"`), `Batería Ext` (`"14.07 v"`), `Batería Int` (`"4.09 v"`), `Potencia Señal` (`"100 %"`), `Horas de motor` (`"0 hrs"`). Filtrar `gps_spike` y capturar `Bloqueo == "ON"` (`bloqueo_activo`).
* **Silencios GPS:** Nunca imputar días sin reporte como `0 km`.
* **Privacidad (Ley N.° 29733):** Descartar `lat`, `lng` y `address` tras la extracción; **nunca pintar mapas de rutas con coordenadas exactas** que delaten domicilios o rutinas personales.

---

## 5. Metodología analítica, modelado y 3 Carriles Anti-Ghosting (Rol 2: Data & ML)

### 5.1. Validación temporal estricta (Anti-Leakage)
Todo el pipeline recibe `FECHA_CORTE` como parámetro único y ejecuta aserciones automáticas (`assert df_pagos["fecha"] <= FECHA_CORTE` y `assert df_gps["timestamp_lima"] <= FECHA_CORTE`).
* **Esquema *Rolling-Origin*:** Cortes semanales históricos (`2026-10-04`, `2026-10-11`, `2026-10-18`) prediciendo atraso $\ge 7$ días en las dos semanas siguientes.
* **Desglose obligatorio de métricas (solo sobre cortes históricos $\le$ `2026-10-18`):**
  1. **`Recall@20% Global`** (sobre todos los atrasos $\ge 7$ días).
  2. **`Recall@20% Nuevos Episodios`** (sobre el 34.7% que venía con $< 7$ días de atraso).

### 5.2. Arquitectura de modelado y separación de capas
1. **Algoritmo (`ml/train_validate.py`):** `LGBMClassifier` regularizado para ~498 contratos (`max_depth=4`, `num_leaves=15`, `min_child_samples=25`, `learning_rate=0.04`, `n_estimators=150`, `reg_alpha=1.0`, `reg_lambda=2.0`, `subsample=0.8`, `colsample_bytree=0.8`, `random_state=42`, `n_jobs=1`) con manejo nativo de `NaN` para silencios GPS.
2. **Modelo A (Baseline Solo Pagos):** 20 features del Excel/CSV. *Referencia validada en cortes históricos rolling-origin:* `Recall@20% Global = 0.5904`, `ROC-AUC = 0.8737` (`9.08 s`); reportar además `Recall@20% Nuevos Episodios` en `resumen_modelo.json`.
3. **Modelo B (Completo Pagos + GPS):** Mismo algoritmo sumando features de `gps_tramos.parquet` y `gps_eventos.parquet` (pulso operativo 7d vs. 30d, salud del activo `stop_duration`/`Batería Ext`/`Crash Detection` e integridad `dias_sin_senal_7d`/`offline_duration`/`unplugged`).
4. **Capa Post-Modelo (`ml/explain_and_triage.py`):** `contacto_optimo`, `resiliencia` y `guia_servicios_millennium` corren fuera de LightGBM para evitar sobreajuste y proteger el `Recall@20%`.
5. **Explicabilidad y brecha operativa:** `shap.TreeExplainer` $\rightarrow$ Top 3 factores traducidos a español humano (`motivos_negocio`) + brecha objetiva contra la propia línea base de 30 días (`meta_rescate`).

### 5.3. Los 3 Carriles de Triage Anti-Ghosting + Escudo Anti-Fricción

| Carril / Bloque | Arquetipo (`arquetipo_id`) | Señal observable (solo Excel/CSV + API v1) | Guía operativa para el gestor (verificación humana en CRM) |
| :--- | :--- | :--- | :--- |
| **Carril 1 (`SALUD_ACTIVO`)** | `ALERTA_EVENTO_CRITICO` | Evento `Crash Detection` (últimos 7d) + `bloqueo_activo == False`. | **Verificación prioritaria de siniestro:** validar en CRM si ya fue reportado; recordar apoyo de taller/seguro y congelamiento de beneficios si aplica. |
| **Carril 1 (`SALUD_ACTIVO`)** | `CAIDA_SUBITA_ACTIVIDAD` | Al día en pagos + GPS activo (`bloqueo_activo == False`) + caída $> 40\%$ km/horas o `stop_duration` largo / `Bateria Baja`. | **Soporte preventivo (no cobranza):** indagar falla mecánica, batería o imprevisto; verificar en CRM si aplica Asistencia Vial 365, cita en App Lizzo o asistencia médica. |
| **Carril 2 (`ESTRES_FLUJO`)** | `ESTRES_LIQUIDEZ` | $> 1$ pago parcial o acuerdo `Fraccionada` reciente, manteniendo horas activas normales en GPS. | **Reestructuración temprana:** ofrecer acuerdo fraccionado ordenado antes de los 7 días; verificar en CRM beneficios de flujo/puntualidad. |
| **Carril 2 (`ESTRES_FLUJO`)** | `RIESGO_INCUMPLIMIENTO` | Atraso acumulado sostenido + caída persistente de actividad operativa. | **Gestión intensiva con válvula anti-ghosting:** llamada de supervisor para compromiso formal; ante imposibilidad real, informar la **Devolución Voluntaria** vigente. |
| **Carril 3 (`TELEMETRIA_CONTROL`)** | `SILENCIO_GPS_RIESGO` | `offline_duration`, `unplugged`, `"Energía Externa Desconectada"` o `"Posible Manipulacion"` + señales de atraso. | **Verificación técnica prioritaria:** coordinar revisión del rastreador; escalar a riesgo solo si no responde. |
| **Carril 3 (`TELEMETRIA_CONTROL`)** | `UNIDAD_BLOQUEADA` | `bloqueo_activo == True` (sensor `Bloqueo == "ON"`). | **Seguimiento de regularización / desbloqueo:** nunca mezclar con soporte preventivo de taller. |
| **Escudo Anti-Fricción** (`protegido: true`) | `PREPAGADO_TOTAL` / `PREPAGADO_PARCIAL_SEM45` / `SILENCIO_GPS_TECNICO` | **2 contratos** (`2/2` prepagados), **10 contratos** (`1/2` prepagados, solo sem. 45) o `Error de Satelite`/`offline_duration` al día en pagos y sin manipulación. | **Bloqueado para cobranza dura:** `0.0` en las 14 cuotas prepagadas del CSV; derivar fallas puras de señal únicamente a soporte técnico. |

### 5.4. Reglas numéricas de la Capa Post-Modelo
* **`contacto_optimo` (Seguridad Vial, horario comercial `08:00–19:00` Lima):** 4 bloques (`08:00-11:00`, `11:00-14:00`, `14:00-17:00`, `17:00-19:00`). Normalización: $\text{pct\_mov} = \frac{\text{dur\_mov}}{\text{dur\_mov} + \text{dur\_stop}} \times 100$. Confianza `ALTA` ($\ge 5$ días con reporte válido en el bloque), `MEDIA` (`2–4` días), `< 2` días o `SIN_SENAL` $\rightarrow$ `SIN_VENTANA_CONFIABLE`, `pct_tiempo_en_movimiento_franja: null` y `WHATSAPP_CORTO_1_DIGITO`. Si confianza `ALTA`/`MEDIA` y $< 20\%$ movimiento $\rightarrow$ `LLAMADA_PREVENTIVA`. Incluye `dia_habitual_pago` desde el Excel/CSV.
* **`resiliencia` condicional al arquetipo:** `VETERANO_53_PLUS` recibe *"Acuerdo fraccionado exprés"* solo en `CAIDA_SUBITA_ACTIVIDAD` / `ESTRES_LIQUIDEZ`; en `RIESGO_INCUMPLIMIENTO` recibe *"Plan de recuperación con supervisor o salida ordenada (Devolución Voluntaria)"*. `CONSOLIDADO_13_52` y `NUEVO_1_12` ajustan su oferta según arquetipo.

### 5.5. Resumen de API Cloud simplificada (`schema_version: "1.5"`)
* `GET /api/v1/health` (público, sin datos sensibles)
* `POST /api/v1/auth/login` (valida `DEMO_USER` / `DEMO_PASSWORD` desde variables de entorno; entrega token Bearer)
* `GET /api/v1/resumen` (protegido: KPIs, Recall@20% Global + Nuevos, conteos Escudo, Bonus)
* `GET /api/v1/alertas` (protegido: 492 contratos; filtros `solo_top20`, `carril`, `franja`, `canal`, `alerta_invisible`, `solo_protegidos`, `q`)
* `GET /api/v1/contratos/{id_contrato}` (protegido: ficha Triage completa + guion WhatsApp 1 clic)
* `PATCH /api/v1/contratos/{id_contrato}/gestion` *(opcional / en memoria)*: marca gestión humana durante la demo sin requerir base de datos pesada.

---

## 6. Estructura del repositorio, roles y ejecución (Sprint 1 Día)

### 6.1. Estructura del repositorio

```text
millennium-risk/
├── .env.example                 # MILLENNIUM_API_KEY, DEMO_USER, DEMO_PASSWORD, DEMO_SECRET_TOKEN
├── .gitignore                   # BLOQUEA data/, outputs/, .env, *.xlsx, *.parquet, *.db
├── config/
│   └── reglas_cobranza.json     # [Rol 4: Negocio] 3 Carriles, guía CRM, guiones neutrales y regla_dinamica
├── mocks/                       # [Sync #1] 10 alertas + protegidos sintéticos (schema_version: "1.5")
│   ├── alertas_cobranza.json
│   └── resumen_modelo.json
├── ingesta/                     # [Rol 1: Backend] fetch_gps.py (API v1, paginación, UTC->Lima)
├── ml/                          # [Rol 2: Data & ML] baseline, features, modelo, SHAP, triage, validate
├── backend/                     # [Rol 1: Backend] FastAPI cloud (Auth + 3 endpoints core)
├── frontend/                    # [Rol 3: Frontend] Login + Consola Triage + Agenda en Vivo
├── docs/                        # [Rol 4: Negocio] Documentación técnica y arquitectura v1.5
├── data/                        # IGNORADO EN GIT (almacenamiento privado cloud/local; borrar al cierre)
│   ├── raw/                     # Excel/CSV + gps_tramos.parquet + gps_eventos.parquet
│   └── serving/                 # alertas_cobranza.json + resumen_modelo.json
└── outputs/                     # IGNORADO EN GIT -> evaluacion_predicciones.csv (984 filas)
```

### 6.2. Distribución para 4 integrantes (y contingencia para 3)

| Rama | Rol (4 personas) | Carpeta | Entregables paralelos sin bloqueos |
| :--- | :--- | :--- | :--- |
| `feature/backend-ingesta` | **Rol 1: Backend, Ingesta & Cloud** | `ingesta/`, `backend/` | Descarga API v1 (`gps_tramos.parquet`, `gps_eventos.parquet`, sin `lat`/`lng`/`address`); FastAPI en cloud privado con login (`DEMO_USER`/`DEMO_PASSWORD`) y los 3 endpoints core sobre caché privada (`mocks/` $\rightarrow$ `data/serving/`). |
| `feature/ml-pipeline` | **Rol 2: Data & ML** | `ml/` | Baseline (Global + Nuevos Episodios), Modelo Pagos + GPS con uplift, `contacto_optimo` (umbral $\ge 5$d), `resiliencia` condicional, `guia_servicios_millennium`, CSV (984 filas con `0.0` en 14 cuotas exactas) y `validate_outputs.py`. |
| `feature/frontend-console` | **Rol 3: Frontend & Integración** | `frontend/` | Pantalla de Login + Consola Triage "Cero Tablas": **Agenda en Vivo** (`Llamar AHORA \| 08-11..17-19 \| Solo WhatsApp`), 3 Carriles + pestaña Escudo (`solo_protegidos=true`), tarjeta con **Guía CRM Millennium**, guion 1-clic neutral y Panel Uplift. |
| `feature/negocio-qa` | **Rol 4: Negocio & QA** *(Pitch luego)* | `config/`, `mocks/`, `docs/` | Guiones anti-ghosting neutrales + checklist CRM (`reglas_cobranza.json`), `mocks/` v1.5, seguimiento del cambio de regla en Discord, Hallazgo Bonus, auditoría del CSV y gestión de credenciales de prueba para el jurado. |

*(En configuración de **3 personas**, Rol 1 y Rol 4 se fusionan en Persona 2; Rol 2 queda intacto en Persona 1 y Rol 3 en Persona 3).*

### 6.3. Cronograma "Modo 1 Día" (10 horas efectivas en remoto)

| Bloque | Sincronización | Cierre verificable |
| :--- | :--- | :--- |
| **Min 0 – 15** | **Sync #1 (Virtual, 15 min)** | Repo con `.gitignore`, `mocks/` v1.5 y `config/reglas_cobranza.json` congelados en `main`; token y variables cloud configurados. |
| **Hora 0.5 – 2.5** | Asíncrono | **Rol 1:** descarga API v1 (lote piloto de 50 en 30 min) + FastAPI con login en cloud sirviendo `mocks/`. **Rol 2:** Baseline con Global + Nuevos Episodios. **Rol 3:** Login + Agenda en Vivo + 3 Carriles. **Rol 4:** guiones neutrales y checklist CRM. |
| **Hora 2.5 – 6.5** | Asíncrono | **Rol 2:** features GPS + eventos + Modelo Completo + uplift + capa post-modelo v1.5. **Rol 1:** despliegue cloud privado listo para recibir `data/serving/`. **Rol 3:** Ficha Triage + Escudo + Panel Uplift. **Rol 4:** cambio de regla Discord + borrador Bonus. |
| **Hora 6.5 – 7.0** | **Sync #2 (Virtual, 15 min)** | **Rol 2** carga `data/serving/*.json` al volumen privado del cloud y entrega primer CSV candidato. Verificación `validate_outputs.py`. |
| **Hora 7.0 – 9.5** | Asíncrono | **Rol 1 + Rol 3:** switch a `MILLENNIUM_DATA_DIR=data/serving` y prueba de login + flujo end-to-end en la URL desplegada. **Rol 2 + Rol 4:** aplicación del cambio de regla y auditoría final del CSV. |
| **Hora 9.5 – 10.0** | Cierre técnico | Congelar `outputs/evaluacion_predicciones.csv`, verificar bloqueo `401` sin login y guardar usuario de prueba para entregar por canal privado al jurado. |

---

## 7. Checklist obligatorio antes de entregar (Miércoles 2 dic, 4:00 p. m.)

- [ ] `outputs/evaluacion_predicciones.csv` tiene exactamente **984 filas**, encabezados oficiales verificados en Discord, 0 nulos, probabilidades en $[0.0, 1.0]$ y `0.0` **únicamente en las 14 cuotas prepagadas**.
- [ ] Aserción automática de corte temporal (`<= 2026-11-01 23:59:59-05:00`) superada con `eventos` convertidos de **UTC a `America/Lima`**.
- [ ] `resumen_modelo.json` reporta la ventana histórica de validación (`rolling_origin`) y separa `Recall@20% Global` de `Recall@20% Nuevos Episodios` para Solo Pagos vs. Pagos + GPS.
- [ ] Ningún silencio GPS fue imputado como `0 km`, `Encendido` (`ignition`) está excluido y `contacto_optimo` aplica el candado numérico ($\ge 5$ días para `ALTA`, `< 2` $\rightarrow$ `SIN_VENTANA_CONFIABLE`).
- [ ] `bloqueo_activo` se enruta a Carril 3 (`UNIDAD_BLOQUEADA`) y `resiliencia.oferta_sugerida` respeta el arquetipo asignado.
- [ ] La demo cloud exige **usuario y contraseña** (los endpoints `/api/v1/resumen`, `/alertas` y `/contratos/{id}` devuelven `401` sin token) y el almacenamiento del Excel/caché API es estrictamente privado.
- [ ] Ninguna coordenada (`lat`/`lng`), mapa de rutas, dirección (`address`), archivo de datos, `X-API-Key` ni contraseña de demo existe en el repositorio Git (Ley N.° 29733).
- [ ] El cambio de regla de negocio anunciado en el track está incorporado en `config/reglas_cobranza.json`.
- [ ] Plan de borrado programado al cierre de la hackathon (eliminar volumen/servicio cloud y copias locales).