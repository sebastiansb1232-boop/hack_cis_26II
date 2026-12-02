# El Dorado y Asociados — Documento técnico y operativo consolidado

**HACK[CIS] UNI 2026 — Track Dorado: IA & Fintech**  
**Sponsor / Reto:** Millennium (*Del volante a la cuota*: anticipación de atrasos con telemetría GPS e historial de pagos)  
**Equipo:** El Dorado y Asociados  
**Construcción:** Sábado 28 de noviembre al miércoles 2 de diciembre de 2026 (4:00 p. m.) · **Gran Final:** Sábado 5 de diciembre de 2026  
**Versión:** 1.7 (Actualizada al código vigente) — Cloud Privado Autorizado + Semáforo Anti-Ghosting (Fricción Vial) + `nivel_severidad` + Mapa Histórico Bajo Demanda + Entregables 1 y 2 (`schema_version: "1.5"`) (2 de diciembre de 2026)

---

## 1. Resumen ejecutivo

El reto de Millennium busca anticipar qué contratos de leasing vehicular pasarán a tener **7 o más días de atraso en las próximas dos semanas**, combinando **telemetría GPS** con **historial de pagos**, y traducir cada alerta en una **gestión concreta para el equipo de cobranzas**.

Nuestra solución opera estrictamente sobre las **dos únicas fuentes de datos provistas por la hackathon**: (1) el archivo de cuotas y pagos al `2026-11-01` (`millennium-cuotas-y-pagos-1nov.xlsx` / CSV derivado) y (2) la **Integrations API v1** de Millennium Tracker (`GET /api/integrations/v1/code/{code}`).

A partir de estos insumos reales definimos tres pilares de ejecución:

1. **El riesgo observable es operativo antes que financiero:** En el Excel/CSV oficial, la tasa de atraso $\ge 7$ días crece **2.5x** después del primer año de contrato (`10.25%` en cuotas 1–12 vs. `25.83%` en cuotas 53+) y dividir una cuota en $> 1$ pago multiplica el riesgo de la semana siguiente de `18.56%` a `46.55%`.
2. **Triage Anti-Ghosting + Semáforo de Fricción Vial (sin APIs de tráfico de terceros):** No solo priorizamos *a quién* contactar, sino *en qué franja horaria* y *por qué canal* hacerlo para evitar que el conductor cuelgue o haga *ghosting* por estrés en hora punta. Usamos las propias señales de congestión de la API GPS (`drive` a baja velocidad `1–15 km/h`, `idle_duration`, `Frenado brusco`) —y opcionalmente tablas abiertas locales de referencia— sin enviar jamás coordenadas a terceros ni pintar mapas de rutas.
3. **Despliegue Cloud Privado autorizado y simple para hackathon:** Con autorización explícita del responsable de Millennium (29/11/2026), el Excel y el caché procesado de la API se alojan en el **almacenamiento privado** del backend en la nube, protegidos detrás de **usuario y contraseña**, sin llamar a `millenniumtracker.com` en vivo desde la web y con **eliminación total al cierre de la hackathon** (Ley N.° 29733).

### Decisiones de diseño congeladas

| Dimensión | Decisión |
| :--- | :--- |
| **Fuentes de datos reales** | Exclusivamente (1) `millennium-cuotas-y-pagos-1nov.xlsx` (o CSV) y (2) `Integrations API v1` (`GET /code/{code}`). Cualquier referencia abierta de tráfico (si se usa) se precarga en local; nunca se envían coordenadas a APIs externas. |
| **Propósito central** | Prioridad 1: CSVs oficiales con probabilidades predichas y ranking Top 20%: **Entregable 1** a nivel contrato (`492` contratos en `outputs/evaluacion_predicciones.csv`, ADR-0001) y **Entregable 2** a nivel cuota (`702` cuotas en `outputs/predicciones_cuota.csv` con ingesta incremental nov 2–8, ADR-0003). Prioridad 2: Consola **Gosti** (Triage Anti-Ghosting en 3 carriles + `nivel_severidad` + Escudo Anti-Fricción + Hallazgo Bonus). |
| **Público objetivo** | **Usuario directo:** analistas y gestores de cobranzas de Millennium (operadores del CRM interno). **Decisor estratégico (Jurado):** líderes de Riesgos, Operaciones y Tecnología. *(El conductor es beneficiario indirecto).* |
| **Diferenciador clave** | **Consola Gosti + Agenda Priorizada:** separa en 3 carriles (`Salud del Activo`, `Estrés de Flujo`, `Telemetría y Control`), añade clasificación aditiva de salud de riesgo **`nivel_severidad`** (`VERDE` / `AMBAR` / `NARANJA` / `ROJO`), **Semáforo de Fricción Vial por Franja Histórica** (evitar llamar en hora punta/congestión), tarjeta flotante de semáforo por fila (lupita en Agenda), día habitual de pago, selector **Llamada preventiva vs. Guion WhatsApp copiable (1 dígito)**, **Resiliencia condicional**, **Escudo Anti-Fricción** y **Guía de servicios Millennium/Lizzo a verificar en CRM**. |
| **Arquitectura y Cloud** | Batch ML (`<= 2026-11-01` y corte incremental `2026-11-08`) + Azure Blob Storage privado (`raw/` y `serving/`) + Backend Cloud FastAPI (`app/backend/`, Azure App Service, login obligatorio, `schema_version: "1.5"`, persistencia SQLite de gestiones y `/admin/reload`) + Frontend React/TypeScript/Vite (`app/frontend/`, Render Static Site). |
| **Privacidad (Ley N.° 29733)** | Almacenamiento cloud estrictamente privado; cero datos, tokens o contraseñas en Git; demo web protegida con usuario y contraseña; cero `lat`/`lng`/`address` en listados (`/api/v1/alertas`) ni mapas globales de flota; mapa histórico OpenStreetMap/Leaflet habilitado **únicamente bajo demanda** para una sola unidad seleccionada (`?incluir_trayecto=true&dias=7|14`) desde `trayectos_horarios.parquet` privado sin direcciones ni coordenadas textuales; borrado total al finalizar el evento. |

---

## 2. Condiciones oficiales de nube y frontera estricta de datos

### 2.1. Reglas aprobadas por Millennium para el backend en la nube (29/11/2026)

1. **Almacenamiento privado:** El Excel y los resultados cacheados de la API viven únicamente en el volumen/almacenamiento privado del backend (prohibido usar buckets públicos, bases de datos abiertas o enlaces directos de descarga).
2. **Cero secretos ni datos en el repositorio:** Ni el Excel, ni los dumps de la API, ni `X-API-Key`, ni las credenciales del login se suben a Git; todo entra por variables de entorno o archivos excluidos en `.gitignore`.
3. **Demo con usuario y contraseña obligatorios:** Todo acceso a datos de contratos (`/resumen`, `/alertas`, `/contratos/{id}` y `PATCH` opcional) exige autenticación Bearer. Solo `/health` y `/auth/login` permanecen públicos sin exponer datos. Se comparte un usuario de prueba al jurado por canal privado de entrega.
4. **Eliminación al cierre:** Al terminar la hackathon se eliminan los datos de la nube, snapshots/backups y cualquier copia local (Ley N.° 29733).

### 2.2. Qué datos SÍ tenemos y qué NO tenemos

| Qué SÍ tenemos (100% computable) | Qué NO tenemos (el sistema NUNCA lo infiere ni simula) | Cómo lo resuelve nuestro diseño |
| :--- | :--- | :--- |
| **Excel/CSV de cuotas y pagos (10 columnas):** `Código de cliente`, `Código de unidad (API)`, `N° de cuota`, fechas esperadas/de pago, `N° de pagos`, días de atraso y `Comentario` (`Fraccionada`, `Refinanciada`). | Marca/producto del contrato (no sabemos si un `CLIxxxxx` es taxi **Lizzo** o moto **Lima Bikes**, ni producto A/B/C), montos en soles ni saldo pendiente parcial. | Todo cálculo y guion es **agnóstico a monto y marca**; no se inventan ahorros en soles ni se asume tipo de vehículo. |
| **Integrations API v1 (histórico `31 ago – 1 nov 2026`):** tramos `drive`/`stop`, velocidad `s`, `Odómetro Total`, `Batería Ext`/`Int`, `Potencia Señal`, `Bloqueo`, y eventos (`stop_duration`, `offline_duration`, `idle_duration`, `unplugged`, `night_driving`, `Crash Detection`, `Bateria Baja`, `Frenado brusco`, `Error de Satelite`, `Posible Manipulacion`). | Streaming GPS en tiempo real, historial de llamadas contestadas, acceso al CRM de **Programa Lizzo+**, historial de talleres en **App Lizzo** o envío automático de WhatsApp. | El MVP corre en modo **batch al corte `2026-11-01`** con caché privada en el cloud. La franja sugerida se presenta como **patrón histórico** (no disponibilidad en vivo) y los servicios de Millennium/Lizzo aparecen como **checklist a verificar en CRM** (`requiere_verificacion_crm: true`). |

### 2.3. Acoplamiento operativo al ecosistema real de Millennium (guía al gestor humano)

| Señal real en Excel/CSV o Integrations API v1 | Servicio vigente de Millennium/Lizzo a verificar en CRM | Propósito anti-ghosting |
| :--- | :--- | :--- |
| `Bateria Baja` / voltaje bajo en `Batería Ext` + pagos al día | **Asistencia Vial 365** (paso de corriente / soporte vial, si aplica al contrato). | El primer contacto ofrece ayuda concreta ante una falla observable, no cobranza dura. |
| `stop_duration` prolongado / caída $> 40\%$ de km con GPS activo + pagos al día | **Taller Mecánico / App Lizzo** o **Asistencia Médica 24h** (si el conductor reporta tema personal). | Destraba la causa que impide trabajar y evita que el conductor deje de contestar. |
| `Crash Detection` en el histórico reciente de `gps_eventos.parquet` | **Protocolo de Siniestros** y **congelamiento de beneficios por reparación** (verificar en CRM si ya fue reportado). | Evita cobrar a una unidad siniestrada y acompaña al conductor para no perder cobertura. |
| $> 1$ pago parcial o `Fraccionada` en Excel/CSV + horas normales en GPS | **Acuerdo fraccionado temprano** + verificar en CRM beneficios de flujo (multas, GNV, nivel Lizzo+). | Atiende la estrechez de liquidez antes de que el acuerdo tardío supere los 7 días de atraso. |
| Atraso acumulado sostenido + caída persistente o `offline_duration` / `unplugged` | **Plan de recuperación formal** y, en casos inviables, verificar en contrato/CRM condiciones de **Devolución Voluntaria**. | Reduce el incentivo al *ghosting* y a la desconexión del rastreador cuando el conductor teme una deuda impagable. |

---

## 3. Evidencia cuantitativa del problema y hallazgos clave (Excel/CSV al 1 nov)

El diagnóstico directo de `millennium-cuotas-y-pagos-1nov.xlsx` (498 clientes únicos, `5,457` filas totales: `4,473` históricas y `984` cuotas a predecir del 2–15 nov correspondientes a `492` clientes) demuestra cinco hechos clave (que el pipeline reproduce automáticamente desde el archivo fuente):

### 3.1. La Paradoja de la Antigüedad (Candidato directo al Hallazgo Bonus)
En cuotas observables (hasta 25 oct, `3,979` cuotas, excluyendo 24 refinanciadas), la tasa de atraso $\ge 7$ días **crece 2.5 veces con la antigüedad del contrato**:

| Tramo de antigüedad (`N° de cuota`) | Cuotas observables | Tasa de atraso $\ge 7$ días | Nuevos episodios (venía $< 7$ días) |
| :--- | ---: | ---: | ---: |
| **Cuotas 1–12** (0–3 meses) | 478 | **10.25%** | **5.88%** |
| **Cuotas 13–26** (3–6 meses) | 678 | **15.19%** | Intermedio |
| **Cuotas 27–52** (6–12 meses) | 1,166 | **21.36%** | Intermedio |
| **Cuotas 53+** ($> 12$ meses) | 1,603 | **25.83%** | **12.06%** (se duplica) |

* **Contraste obligatorio con la API GPS:** Al cruzar con `gps_tramos.parquet` y `gps_eventos.parquet`, Rol 2 verificará si el salto en cuotas `53+` se asocia a más `stop_duration`, `Bateria Baja`/`Batería Ext` o `Crash Detection`. Sea que el GPS confirme o refute desgaste operativo, se reporta con transparencia.

### 3.2. La señal temprana del "pago fragmentado"
* Completar una cuota en $> 1$ **pago parcial** en la semana $t-1$ (174 casos observables) eleva la probabilidad de atraso $\ge 7$ días en la semana siguiente de **18.56% a 46.55%** (**2.5x**).
* El **71.90%** de las cuotas `Fraccionada, completada` (121 observables) igual superan los 7 días de atraso (mediana: 12 días).

### 3.3. El 34.7% invisible (donde el GPS genera el uplift)
* En el conjunto observable, el **20.53%** de cuotas (excluyendo 24 refinanciadas; **21.14%** incluyéndolas) tuvo atraso $\ge 7$ días y el **47.39%** de la cartera (236 clientes) cayó en ese umbral al menos una vez.
* El **65.3%** de los atrasos $\ge 7$ días son persistentes, pero el **34.7%** (252 de 726 transiciones) son **episodios nuevos**, incluyendo un **8.5%** (62 casos) que venía estrictamente al día o adelantado ($\le 0$ días).

### 3.4. Concentración del Día Habitual de Pago
* Los vencimientos se distribuyen entre martes y sábado; en el **30.7%** de clientes con $\ge 4$ pagos, al menos el **60%** de sus liquidaciones ocurre el mismo día de la semana (mediana de concentración: **50%**), permitiendo priorizar el contacto 24–48 h antes del día real de liquidación.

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
* **Base URL y endpoint:** `GET https://millenniumtracker.com/api/integrations/v1/code/{code}` con `from` y `to` en ISO-8601 y header `X-API-Key` (no usar `api_key` en query para evitar filtración en logs; `dato` se ignora).
* **Control de cuota compartido (`30–40 req/min`):** **Nunca** consultar `millenniumtracker.com` en vivo al hacer clic en el frontend. Aunque el límite oficial es `240 req/60 s`, es compartido entre los 22 equipos; descargar en batch a `30–40 req/min`, respetando `Retry-After` en `429 too_many_requests`, y cachear en el almacenamiento privado del backend.
* **Validación de `time_window` (`desde` efectivo):** La key puede tener `time_window` de `24h`, `7d` o `all` (desde `2026-01-01 UTC`). Verificar el campo `desde` efectivo de cada respuesta; si la key recorta el inicio del rango, registrar cobertura incompleta en `ingesta_log.json` y **nunca** imputar esos días faltantes como cero actividad.
* **Partición adaptativa y paginación real de eventos:** Ante `422 range_too_large`, iniciar con ventanas de 14 días y reducir adaptativamente el intervalo si vuelve a devolver `422`. Para `eventos`, usar `limit=2000`, recordar que `eventos.count` solo cuenta la página actual (no el total global), iterar siempre hasta `hasMore == false` y deduplicar por `items[].id`.
* **Manejo estricto de errores (`404`/`409`):** Registrar en `ingesta_log.json` cualquier `404 code_not_found`, `409 code_not_unique`, `422`, `500` o `503` y omitir la unidad sin intentar emparejarla por heurísticas.
* **Zonas horarias (crítico para anti-leakage):** `historial.items[].positions[].t` está en **`America/Lima` (UTC-5)**, mientras que `eventos.items[].time`, `desde` y `hasta` están en **`UTC`**. Todo se normaliza a `America/Lima` antes de cortar en `2026-11-01 23:59:59-05:00`.
* **Sensores y unidades:** Descartar `Encendido` (`ignition` no confiable); medir actividad real con `status == "drive"`, `Movimiento == "ON"` y velocidad `s > 0` (`positions[].s` es string). Parsear unidades en `Odómetro Total` (`"628 km"`), `Batería Ext` (`"14.07 v"`), `Batería Int` (`"4.09 v"`), `Potencia Señal` (`"100 %"`), `Horas de motor` (`"0 hrs"`). Filtrar `gps_spike` y capturar `Bloqueo == "ON"` (`bloqueo_activo`).
* **Silencios GPS y Privacidad (Ley N.° 29733):** Nunca imputar días sin reporte como `0 km`. Descartar `lat`, `lng` y `address` tras el ETL; **nunca enviar coordenadas a APIs de tráfico de terceros ni pintar mapas de rutas con coordenadas exactas**.

---

## 5. Metodología analítica, modelado y 3 Carriles Anti-Ghosting (Rol 2: Data & ML)

### 5.1. Validación temporal estricta (Anti-Leakage)
Todo el pipeline recibe `FECHA_CORTE` como parámetro único y ejecuta aserciones automáticas (`assert df_pagos["fecha"] <= FECHA_CORTE` y `assert df_gps["timestamp_lima"] <= FECHA_CORTE`).
* **Esquema *Rolling-Origin*:** Cortes semanales históricos (`2026-10-04`, `2026-10-11`, `2026-10-18`) prediciendo atraso $\ge 7$ días en las dos semanas siguientes.
* **Desglose obligatorio de métricas (solo sobre cortes históricos $\le$ `2026-10-18`):**
  1. **`Recall@20% Global`** (sobre todos los atrasos $\ge 7$ días).
  2. **`Recall@20% Nuevos Episodios`** (sobre el 34.7% que venía con $< 7$ días de atraso).
* No se afirma calibración ni mejora (*uplift*) hasta comparar ambos modelos bajo el mismo esquema temporal con los Parquet reales.

### 5.2. Arquitectura de modelado y separación de capas
1. **Algoritmo (`ml/train_validate.py`):** `LGBMClassifier` regularizado para ~498 contratos (`max_depth=4`, `num_leaves=15`, `min_child_samples=25`, `learning_rate=0.04`, `n_estimators=150`, `reg_alpha=1.0`, `reg_lambda=2.0`, `subsample=0.8`, `colsample_bytree=0.8`, `random_state=42`, `n_jobs=1`) con manejo nativo de `NaN` para silencios GPS.
2. **Modelo A (Baseline Solo Pagos):** 20 features del Excel/CSV. *Referencia inicial:* `Recall@20% Global = 0.5904`, `ROC-AUC = 0.8737` (`9.08 s`); reportar además `Recall@20% Nuevos Episodios` en `resumen_modelo.json`.
3. **Modelo B (Completo Pagos + GPS):** Mismo algoritmo sumando features de `gps_tramos.parquet` y `gps_eventos.parquet` (pulso operativo 7d vs. 30d, salud del activo `stop_duration`/`Batería Ext`/`Crash Detection` e integridad `dias_sin_senal_7d`/`offline_duration`/`unplugged`).
4. **Capa Post-Modelo (`ml/explain_and_triage.py`):** `contacto_optimo` (con Índice de Fricción Vial), `resiliencia` y `guia_servicios_millennium` corren fuera de LightGBM para evitar sobreajuste y proteger el `Recall@20%`.
5. **Explicabilidad y brecha operativa:** `shap.TreeExplainer` $\rightarrow$ Top 3 factores traducidos a español humano (`motivos_negocio`) + brecha objetiva contra la propia línea base de 30 días (`meta_rescate`).

### 5.3. Los 3 Carriles de Triage Anti-Ghosting + Escudo Anti-Fricción

| Carril / Bloque | Arquetipo (`arquetipo_id`) | Señal observable (solo Excel/CSV + API v1) | Guía operativa para el gestor (verificación humana en CRM) |
| :--- | :--- | :--- | :--- |
| **Carril 1 (`SALUD_ACTIVO`)** | `ALERTA_EVENTO_CRITICO` | Evento `Crash Detection` (últimos 7d) + `bloqueo_activo == False`. | **Verificación prioritaria de siniestro:** validar en CRM si ya fue reportado; recordar apoyo de taller/seguro y congelamiento de beneficios si aplica. |
| **Carril 1 (`SALUD_ACTIVO`)** | `CAIDA_SUBITA_ACTIVIDAD` | Al día en pagos + GPS activo (`bloqueo_activo == False`) + caída $> 40\%$ km/horas o `stop_duration` largo / `Bateria Baja`. | **Soporte preventivo (no cobranza):** indagar falla mecánica, batería o imprevisto; verificar en CRM si aplica Asistencia Vial 365, cita en App Lizzo o asistencia médica. |
| **Carril 2 (`ESTRES_FLUJO`)** | `ESTRES_LIQUIDEZ` | $> 1$ pago parcial o acuerdo `Fraccionada` reciente, manteniendo horas activas normales en GPS. | **Reestructuración temprana:** ofrecer acuerdo fraccionado ordenado antes de los 7 días; verificar en CRM beneficios de flujo/puntualidad. |
| **Carril 2 (`ESTRES_FLUJO`)** | `RIESGO_INCUMPLIMIENTO` | Atraso acumulado sostenido + caída persistente de actividad operativa. | **Gestión intensiva con válvula anti-ghosting:** llamada de supervisor para compromiso formal; ante imposibilidad real, verificar en contrato/CRM condiciones de **Devolución Voluntaria**. |
| **Carril 3 (`TELEMETRIA_CONTROL`)** | `SILENCIO_GPS_RIESGO` | `offline_duration`, `unplugged`, `"Energía Externa Desconectada"` o `"Posible Manipulacion"` + señales de atraso. | **Verificación técnica prioritaria:** coordinar revisión del rastreador; escalar a riesgo solo si no responde. |
| **Carril 3 (`TELEMETRIA_CONTROL`)** | `UNIDAD_BLOQUEADA` | `bloqueo_activo == True` (sensor `Bloqueo == "ON"`). | **Seguimiento de regularización / desbloqueo:** nunca mezclar con soporte preventivo de taller. |
| **Escudo Anti-Fricción** (`protegido: true`) | `PREPAGADO_TOTAL` / `PREPAGADO_PARCIAL_SEM45` / `SILENCIO_GPS_TECNICO` | **2 contratos** (`2/2` prepagados), **10 contratos** (`1/2` prepagados, solo sem. 45) o `Error de Satelite`/`offline_duration` al día en pagos y sin manipulación. | **Bloqueado para cobranza dura:** `0.0` en las 14 cuotas prepagadas del CSV; derivar fallas puras de señal únicamente a soporte técnico. |

### 5.4. Semáforo Anti-Ghosting: Franja Histórica + Índice de Fricción Vial (`contacto_optimo`)
Calculado estrictamente sobre el histórico de la unidad (`<= 2026-11-01`) en **4 bloques comerciales (`08:00-11:00`, `11:00-14:00`, `14:00-17:00`, `17:00-19:00` hora Lima)**. Se presenta siempre como **franja histórica sugerida** (no disponibilidad en tiempo real) y **nunca** recomienda llamar mientras el vehículo esté en movimiento:

1. **Normalización de actividad por bloque:** $\text{pct\_mov} = \frac{\text{dur\_mov}}{\text{dur\_mov} + \text{dur\_stop}} \times 100$ solo sobre días con reporte GPS válido.
2. **Índice de Fricción Vial (tráfico/estrés sin APIs externas):** Para cada bloque horario se mide si la unidad presenta firma de congestión/hora punta: velocidad promedio en `drive` entre `1` y `15 km/h`, alta incidencia de `idle_duration` o eventos `Frenado brusco` / `Aceleracion brusca`. *(Opcionalmente puede cruzarse en local con una tabla abierta de horarios punta de Lima, sin enviar coordenadas a terceros).*
3. **Regla del Semáforo y Candado de Cobertura:**
   * **Verde — Baja Fricción (`LLAMADA_PREVENTIVA` tentativa):** Confianza `ALTA` ($\ge 5$ días válidos en el bloque) o `MEDIA` (`2–4` días), `< 20%` tiempo en movimiento y sin firma de congestión/estrés vial en ese bloque.
   * **Ámbar — Alta Fricción / Hora Punta (`WHATSAPP_CORTO_1_DIGITO`):** Bloque con alta actividad en `drive` o firma de tráfico pesado (`1–15 km/h`, `idle_duration`, frenados bruscos). Se desaconseja la llamada para evitar rechazo y *ghosting*; se ofrece guion WhatsApp copiable (máx. 3 líneas, respuesta `1 / 2 / 3`).
   * **Gris — Cobertura insuficiente (`SIN_VENTANA_CONFIABLE`):** `< 2` días válidos en el bloque o `estado_gps == "SIN_SENAL"` $\rightarrow$ `pct_tiempo_en_movimiento_franja: null` y canal `WHATSAPP_CORTO_1_DIGITO`.
4. **Día habitual de pago (`dia_habitual_pago`):** Moda del día de la semana de pagos completados desde el Excel/CSV.
5. **Resiliencia condicional (`resiliencia`):** `VETERANO_53_PLUS` recibe *"Acuerdo fraccionado exprés"* solo en `CAIDA_SUBITA_ACTIVIDAD` / `ESTRES_LIQUIDEZ`; en `RIESGO_INCUMPLIMIENTO` recibe *"Plan de recuperación con supervisor o evaluación de salida ordenada (Devolución Voluntaria)"*.

### 5.5. Clasificación aditiva de salud de riesgo (`nivel_severidad`)
Además de la probabilidad continua (`probabilidad_atraso`) y del Semáforo Anti-Ghosting (que mide fricción vial/contactabilidad), la capa de triage (`ml/explain_and_triage.py`, parametrizada en `config/reglas_cobranza.json`) asigna un nivel discreto de severidad sin alterar las probabilidades de los CSVs oficiales:
* **`ROJO`** (`probabilidad_atraso >= 0.80`): riesgo crítico; intervención preventiva prioritaria.
* **`NARANJA`** (`0.65 <= probabilidad_atraso < 0.80`): riesgo elevado; seguimiento cercano en la semana.
* **`AMBAR`** (`0.35 <= probabilidad_atraso < 0.65`): riesgo moderado; monitoreo preventivo.
* **`VERDE`** (`probabilidad_atraso < 0.35`): riesgo bajo / saludable.

En la interfaz (`CarteraView.tsx`, `ClientActionRail.tsx` y tarjeta flotante de `AgendaView.tsx`) se presenta con insignia propia (`.sev-badge`), manteniéndolo visualmente distinto del Semáforo de Contactabilidad (`Baja fricción` / `Alta fricción` / `Sin ventana GPS`).

### 5.6. Resumen de API Cloud (`app/backend/`, `schema_version: "1.5"`)
* `GET /api/v1/health` (público, sin datos sensibles; devuelve `schema_version` y `data_mode`)
* `POST /api/v1/auth/login` (valida `DEMO_USER` / `DEMO_PASSWORD` desde env vars; entrega token Bearer)
* `GET /api/v1/resumen` (protegido: KPIs, Recall@20% Global + Nuevos, conteos Escudo, Bonus)
* `GET /api/v1/alertas` (protegido: 492 contratos; incluye `nivel_severidad`; filtros `solo_top20`, `carril`, `franja`, `canal`, `alerta_invisible`, `solo_protegidos`, `motivo_proteccion`, `q`)
* `GET /api/v1/contratos/{id_contrato}` (protegido: ficha Triage completa + `nivel_severidad` + Semáforo Anti-Ghosting + guion WhatsApp copiable; admite `?incluir_trayecto=true&dias=7|14` para mapa histórico bajo demanda de una sola unidad)
* `PATCH /api/v1/contratos/{id_contrato}/gestion` (protegido: persiste estado de gestión en SQLite vía `GESTIONES_DB_PATH` o RAM como fallback)
* `POST /api/v1/contratos/{id_contrato}/speech-ia` (protegido: genera speech personalizado con LLM —DeepSeek/Gemini/OpenAI vía `urllib.request`— bajo guardrails anti-PII y sin mencionar GPS ni score, con fallback determinístico seguro)
* `GET /api/v1/admin/status` y `POST /api/v1/admin/reload` (protegidos: diagnóstico booleano de `raw/` y recarga en caliente desde Azure Blob `serving/` sin reiniciar App Service).

---

## 6. Estructura del repositorio, roles y ejecución al miércoles 2 dic (4:00 p. m.)

```text
hack_cis_26II/
├── .env.example                 # MILLENNIUM_API_KEY, DEMO_USER, DEMO_PASSWORD, DEMO_SECRET_TOKEN, AZURE_*
├── .gitignore                   # BLOQUEA data/, outputs/, .env, *.xlsx, *.parquet, *.db
├── config/
│   └── reglas_cobranza.json     # [Rol 4: Negocio] Umbrales (incl. nivel_severidad), 3 Carriles, guía CRM y guiones
├── mocks/                       # 11 contratos sintéticos (schema_version: "1.5", incluye nivel_severidad)
│   ├── alertas_cobranza.json
│   └── resumen_modelo.json
├── ingesta/                     # [Rol 1: Backend] fetch_gps.py + fetch_trayectos.py (API v1, UTC->Lima, Azure raw/serving)
├── ml/                          # [Rol 2: Data & ML] clean_excel, features, train_validate, train_cuota, explain_and_triage, validate_outputs
├── app/
│   ├── backend/                 # [Rol 1: Backend] FastAPI cloud (Auth, /api/v1/*, speech_llm.py, Azure Blob + caché disco + SQLite gestiones)
│   └── frontend/                # [Rol 3: Frontend] Consola Gosti (Landing, Login, Agenda + lupita semáforo, Speech IA editable, Cartera, Resumen, Tour, Claro/Oscuro)
├── predicciones/                # Entregables CSV finales (predicciones_contrato.csv 492 y predicciones_cuota.csv 702)
├── tests/                       # Suite pytest (pipeline ML, validador QA y backend FastAPI)
├── docs/                        # Documentación técnica, arquitectura, EDA/diccionario y ADRs (0001–0003)
├── data/                        # IGNORADO EN GIT (espejo local / Azure Blob privado; borrar al cierre)
│   ├── raw/                     # Excel + gps_tramos*.parquet + gps_eventos*.parquet + ingesta_log*.json
│   └── serving/                 # alertas_cobranza.json + resumen_modelo.json + trayectos_horarios.parquet
└── outputs/                     # IGNORADO EN GIT (salidas locales intermedias del pipeline)
```

| Rama | Rol (4 personas) | Carpeta | Entregables paralelos sin bloqueos |
| :--- | :--- | :--- | :--- |
| `feature/backend-ingesta` | **Rol 1: Backend, Ingesta & Cloud** | `ingesta/`, `backend/` | Descarga API v1 (`gps_tramos.parquet`, `gps_eventos.parquet`, `ingesta_log.json`, sin `lat`/`lng`/`address`); FastAPI en cloud privado con login (`DEMO_USER`/`DEMO_PASSWORD`) y los 3 endpoints core (`mocks/` $\rightarrow$ `data/serving/`). |
| `feature/ml-pipeline` | **Rol 2: Data & ML** | `ml/` | Baseline (Global + Nuevos Episodios), Modelo Pagos + GPS con uplift, `contacto_optimo` (con Índice de Fricción Vial y candado $\ge 5$d), `resiliencia` condicional, `guia_servicios_millennium`, CSV (984 filas con `0.0` en 14 cuotas exactas) y `validate_outputs.py`. |
| `feature/frontend-console` | **Rol 3: Frontend & Integración** | `frontend/` | Pantalla de Login + Consola Triage "Cero Tablas": **Agenda Priorizada** (`Prioridad alta \| 08-11..17-19 \| Solo WhatsApp`), 3 Carriles + pestaña Escudo (`solo_protegidos=true`), Semáforo Anti-Ghosting, Guía CRM, guion 1-clic copiable y Panel Uplift. |
| `feature/negocio-qa` | **Rol 4: Negocio & QA** *(Pitch luego)* | `config/`, `mocks/`, `docs/` | Guiones anti-ghosting neutrales + checklist CRM (`reglas_cobranza.json`), `mocks/` v1.5, seguimiento del cambio de regla en Discord, Hallazgo Bonus, auditoría del CSV y credenciales de prueba para el jurado. |

*(En configuración de **3 personas**, Rol 1 y Rol 4 se fusionan en Persona 2; Rol 2 queda intacto en Persona 1 y Rol 3 en Persona 3).*

---

## 7. Checklist obligatorio antes de entregar (Miércoles 2 dic, 4:00 p. m.)

- [ ] `outputs/evaluacion_predicciones.csv` tiene exactamente **984 filas**, encabezados oficiales verificados en Discord, 0 nulos, probabilidades en $[0.0, 1.0]$ y `0.0` **únicamente en las 14 cuotas prepagadas**.
- [ ] Aserción automática de corte temporal (`<= 2026-11-01 23:59:59-05:00`) superada con `eventos` convertidos de **UTC a `America/Lima`**.
- [ ] `resumen_modelo.json` reporta la ventana histórica de validación (`rolling_origin`) y separa `Recall@20% Global` de `Recall@20% Nuevos Episodios` para Solo Pagos vs. Pagos + GPS.
- [ ] Ningún silencio GPS ni recorte por `time_window` fue imputado como `0 km`, `Encendido` (`ignition`) está excluido y `contacto_optimo` aplica el Semáforo de Fricción Vial + candado numérico ($\ge 5$d `ALTA`, `< 2`d $\rightarrow$ `SIN_VENTANA_CONFIABLE`).
- [ ] `bloqueo_activo` se enruta a Carril 3 (`UNIDAD_BLOQUEADA`) y `resiliencia.oferta_sugerida` respeta el arquetipo asignado.
- [ ] La demo cloud exige **usuario y contraseña** (`/resumen`, `/alertas` y `/contratos/{id}` devuelven `401` sin token) y el almacenamiento del Excel/caché API es estrictamente privado.
- [ ] Ninguna coordenada (`lat`/`lng`), mapa de rutas, dirección (`address`), archivo de datos, `X-API-Key` ni contraseña de demo existe en Git ni se envía a APIs externas (Ley N.° 29733).
- [ ] El cambio de regla de negocio anunciado en el track está incorporado en `config/reglas_cobranza.json`.
- [ ] Plan de borrado programado al cierre de la hackathon (eliminar volumen/servicio cloud, snapshots/logs y copias locales).