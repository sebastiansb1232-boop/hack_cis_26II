# Especificación — Migración del Pipeline de Rol 2 (Data & ML) al Contrato `schema_version: "1.5"` (Spec v1.7)

## Problem Statement

El pipeline actual de Data & ML genera artefactos bajo el esquema `v1.2` (tres archivos JSON separados, carril `TELEMETRIA_RIESGO`, sin Arquetipos de Riesgo, sin Semáforo de Fricción Vial, sin Resiliencia condicional al arquetipo, sin Guía de Servicios Millennium y sin `Recall@20% Nuevos Episodios`). Sin embargo, el repositorio principal (`main`) congeló la arquitectura `v1.7` con el contrato **`schema_version: "1.5"`** esperado por el Backend FastAPI en Azure y el Frontend de la Consola de Triage.

Si no se alinea el pipeline de Rol 2 a este contrato antes de integrar con Azure, los endpoints del Backend no podrán filtrar por los campos congelados, los Contratos con Unidad bloqueada se enrutarán erróneamente a soporte de taller en lugar de Telemetría y Control, y el jurado no verá los diferenciadores clave (Semáforo de Fricción Vial, Escudo Anti-Fricción unificado, Guía CRM verificable y uplift en Nuevos Episodios).

## Solution

Actualizar el motor analítico, la capa de reglas configurables, la exportación de artefactos y el validador de QA del Rol 2 para producir de forma determinista y sin fugas temporales (`<= 2026-11-01`) el contrato unificado **`schema_version: "1.5"`** (dos archivos JSON de serving para 492 Contratos + el CSV oficial de 492 Contratos), incorporando todos los pilares diferenciadores de la spec v1.7 y respetando estrictamente la frontera de Rol 2 y la Ley N.° 29733.

## User Stories

1. Como Gestor, quiero recibir un único archivo de alertas con los 492 Contratos que incluya la bandera de Escudo Anti-Fricción, para consultar tanto la cola priorizada Top 20% como la pestaña de Contratos protegidos desde una sola fuente coherente.
2. Como Gestor, quiero que los Contratos con Prepago Total y los Contratos con Silencio GPS Técnico queden fuera del Top 20% de cobranza dura, para evitar contactar por mora a conductores ya cubiertos o con una falla técnica del rastreador.
3. Como Gestor, quiero identificar en el Escudo Anti-Fricción a los 10 Contratos con Prepago Parcial (semana 45 cubierta), manteniendo su probabilidad real evaluada para la semana 46, para no cobrarles antes de tiempo sin perder visibilidad del riesgo de la siguiente semana.
4. Como Gestor, quiero que cada Contrato con Unidad bloqueada sea enrutado con máxima prioridad al Carril de Triage **Telemetría y Control** bajo el Arquetipo de Riesgo `UNIDAD_BLOQUEADA`, para gestionar regularización o desbloqueo y nunca mezclarlo con soporte preventivo de taller.
5. Como Gestor, quiero que cada Contrato priorizado tenga un Arquetipo de Riesgo explícito dentro de su Carril de Triage (`ALERTA_EVENTO_CRITICO`, `CAIDA_SUBITA_ACTIVIDAD`, `ESTRES_LIQUIDEZ`, `RIESGO_INCUMPLIMIENTO`, `SILENCIO_GPS_RIESGO` o `UNIDAD_BLOQUEADA`), para entender en cinco segundos la causa operativa del riesgo.
6. Como Gestor, quiero ver la Ventana de Contacto Óptimo enriquecida con el Semáforo de Fricción Vial (combinando telemetría de congestión de la Unidad y referencia local de horas punta de Lima), para evitar llamar en momentos de tráfico pesado y reducir el rechazo o *ghosting*.
7. Como Gestor, quiero que si una Unidad está estacionada en una franja de hora punta de Lima (por ejemplo, un conductor de turno nocturno) se respete su telemetría real como Fricción Vial baja, para no descartar su mejor ventana real de llamada.
8. Como Gestor, quiero que si una Unidad no tiene señal GPS, tiene menos de dos días de cobertura válida en las franjas comerciales o registra desconexión técnica prolongada, la Ventana de Contacto Óptimo se bloquee en `SIN_VENTANA_CONFIABLE` con canal WhatsApp corto de 1 dígito, para nunca recomendar una llamada sin respaldo de datos.
9. Como Gestor, quiero ver el día habitual de pago de cada Contrato junto con la Ventana de Contacto Óptimo, para priorizar el contacto preventivo 24–48 horas antes del día real en que el conductor suele liquidar.
10. Como Gestor, quiero que la oferta sugerida en Resiliencia dependa tanto de la antigüedad del Contrato como de su Arquetipo de Riesgo, para ofrecer acuerdos exprés ante problemas operativos puntuales y planes formales o Devolución Voluntaria ante incumplimiento sostenido.
11. Como Gestor, quiero ver una Guía de Servicios Millennium con `requiere_verificacion_crm: true` y un checklist concreto de palancas vigentes de Millennium o Lizzo, para saber qué beneficios validar en el CRM interno antes de llamar sin que el sistema invente elegibilidad.
12. Como Gestor, quiero ver tres motivos de riesgo traducidos a español claro (`motivos_negocio`) derivados de SHAP, la brecha operativa frente a la línea base de 30 días (`meta_rescate`) y guiones copiables de WhatsApp (`opciones_rescate`), para ejecutar la gestión sin interpretar variables técnicas.
13. Como líder de Riesgos / Jurado, quiero que el resumen del modelo reporte tanto `Recall@20% Global` como `Recall@20% Nuevos Episodios` (y sus respectivos *uplifts* en puntos porcentuales al sumar GPS) sobre los 4 cortes maduros históricos (`2026-09-20` a `2026-10-11`), para verificar con rigor temporal que la telemetría mejora la detección temprana de atrasos sorpresivos sin censura ni fugas de datos.
14. Como analista de Negocio / QA (Rol 4), quiero poder modificar umbrales, textos de Resiliencia, checklists de Guía de Servicios Millennium, horarios punta de Lima y la regla de negocio activa únicamente desde el archivo de configuración, para aplicar el cambio de regla en vivo sin editar código y observar su impacto en `delta_cambio_regla`.
15. Como evaluador de la hackathon, quiero que el CSV oficial respete exactamente las 492 filas y encabezados de la plantilla oficial sin nulos ni duplicados, con probabilidades en `[0.0, 1.0]` y `0.0` forzado únicamente en los 2 Contratos con Prepago Total.
16. Como desarrollador de Backend (Rol 1), quiero recibir los dos archivos JSON de serving validados automáticamente contra el contrato `schema_version: "1.5"` y libres de `NaN` o coordenadas (`lat`/`lng`/`address`), para cargarlos en el almacenamiento privado de Azure App Service con garantía de compatibilidad y cumplimiento de la Ley N.° 29733.

## Implementation Decisions

### 1. Frontera del alcance y respeto a ADRs
- Se modifican únicamente los módulos de configuración, ingeniería de features GPS, entrenamiento/validación temporal, explicabilidad/triage, exportación de artefactos, orquestación del pipeline y validación de QA del Rol 2.
- No se modifican el backend FastAPI ni el workflow de GitHub Actions de Azure (propiedad exclusiva de Rol 1).
- Se respetan **ADR 0001** (CSV oficial de 492 Contratos con `0.0` solo en los 2 Contratos de Prepago Total; los 10 de Prepago Parcial mantienen probabilidad real) y **ADR 0002** (Fricción Vial híbrida 100% local sin Google Maps API).

### 2. Contrato de configuración extensible
- El cargador de configuración (Pydantic v2) se amplía para validar y exponer:
  - `regla_negocio_activa` (identificador de la regla vigente, p. ej. `R1_BASE`).
  - `referencia_trafico_lima`: `fuente` (TomTom Traffic Index — Lima), `bloques_hora_punta` (`["08:00-11:00", "17:00-19:00"]`), `velocidad_congestion_min_kmh` (`1.0`) y `velocidad_congestion_max_kmh` (`15.0`).
  - Matriz de `ofertas_resiliencia_por_arquetipo` indexada por `(segmento_antiguedad, arquetipo_id)` con fallback seguro por segmento.
  - Catálogo `guia_servicios_por_arquetipo` con `servicios_a_verificar_en_crm` y `palanca_anti_ghosting` por `arquetipo_id` (siempre emitiendo `requiere_verificacion_crm: true`).
  - Catálogo de `arquetipos` (etiqueta legible, tono de gestión y `opciones_rescate` con guion WhatsApp copiable por arquetipo).

### 3. Ingeniería GPS para Fricción Vial por bloque horario
- El módulo de features GPS calcula, además de `pct_mov_bloque_{k}` y `dias_cov_bloque_{k}` en los 4 bloques comerciales (`08:00-11:00`, `11:00-14:00`, `14:00-17:00`, `17:00-19:00` en `America/Lima`), las señales por bloque necesarias para Fricción Vial:
  - Velocidad promedio en `drive` por bloque (`vel_prom_drive_bloque_{k}`).
  - Conteo de eventos de congestión/estrés vial por bloque (`eventos_friccion_bloque_{k}`: `idle_duration`, `Frenado brusco`, `Aceleracion brusca`).
- Se conserva la regla estricta de no imputar días sin reporte GPS ni recortes de `time_window` como `0 km`, preservando `NaN` para LightGBM y `null` en JSON.

### 4. Validación temporal `rolling-origin` y `Recall@20% Nuevos Episodios`
- El módulo de entrenamiento y validación mantiene los **4 cortes maduros** (`2026-09-20`, `2026-09-27`, `2026-10-04`, `2026-10-11`), evitando la censura a la derecha del `2026-10-18`.
- En cada fold *rolling-origin* se calcula, además de `Recall@20% Global` y `ROC-AUC`, **`Recall@20% Nuevos Episodios`**: proporción de Contratos con `atraso_ultima_cuota_dias < 7` (o `NaN` sin historial previo de mora $\ge 7$) y `y_true == 1` capturados dentro del **Top 20% global** del corte.
- Al existir datos GPS, se calculan `uplift_global_pp` y `uplift_nuevos_episodios_pp` en puntos porcentuales comparando Modelo Completo vs. Baseline Solo Pagos sobre los mismos cortes; en modo `BASELINE_SOLO_PAGOS` las métricas GPS y *uplifts* se serializan como `null`.

### 5. Motor de Triage, 6 Arquetipos, Escudo Anti-Fricción y Capa Post-Modelo
- **Prioridad de Carriles y Arquetipos:**
  1. `TELEMETRIA_CONTROL`:
     - `UNIDAD_BLOQUEADA` si `bloqueo_activo == True` (prioridad máxima; nunca cae en `SALUD_ACTIVO`).
     - `SILENCIO_GPS_RIESGO` si hay manipulación o desconexión prolongada (`max_offline_horas_14d >= offline_tecnico_horas`) sin cumplir criterio de Escudo técnico.
  2. `SALUD_ACTIVO` (solo si `estado_gps != "SIN_SENAL"` y `bloqueo_activo == False`):
     - `ALERTA_EVENTO_CRITICO` si existe evento `Crash Detection` reciente.
     - `CAIDA_SUBITA_ACTIVIDAD` si hay parada prolongada, batería baja, caída de km o eventos de salud.
  3. `ESTRES_FLUJO`:
     - `ESTRES_LIQUIDEZ` si `pagos_parciales_ultima_cuota > 1` o `cuotas_fraccionadas_30d > 0` o `flag_fraccionada_en_curso == 1`.
     - `RIESGO_INCUMPLIMIENTO` en el resto de casos de flujo (incluyendo casos sin señal de liquidez en `BASELINE_SOLO_PAGOS`).
- **Escudo Anti-Fricción unificado dentro de `alertas_cobranza.json`:**
  - `PREPAGADO_TOTAL`: `protegido = true`, `probabilidad_atraso = 0.0`, `en_top_20 = false`.
  - `SILENCIO_GPS_TECNICO`: `protegido = true`, `en_top_20 = false`.
  - `PREPAGADO_PARCIAL_SEM45`: `protegido = true`, probabilidad real evaluada y `en_top_20` calculado normalmente para semana 46.
  - El Top 20% (`en_top_20 = true`) se selecciona ordenando por probabilidad descendente exclusivamente sobre Contratos elegibles (excluyendo `PREPAGADO_TOTAL` y `SILENCIO_GPS_TECNICO`).
- **Semáforo de Fricción Vial híbrido (`contacto_optimo`):**
  - Candado de seguridad: si `estado_gps == "SIN_SENAL"`, `< 2` días de cobertura en todos los bloques o `max_offline_horas_14d >= offline_tecnico_horas` $\rightarrow$ `franja_horaria: "SIN_VENTANA_CONFIABLE"`, `canal_sugerido: "WHATSAPP_CORTO_1_DIGITO"`, `nivel_friccion_vial: null`, `pct_tiempo_en_movimiento_franja: null`, `dias_con_cobertura_franja: 0`.
  - Evaluación por bloque elegible ($\ge 2$ días de cobertura):
    - Fricción **`ALTA`** si la Unidad tiene firma GPS de congestión (`vel_prom_drive` en `[1, 15] km/h` o `eventos_friccion > 0`) **o** registra movimiento (`pct_mov >= umbral_movimiento_llamada_pct`) dentro de `bloques_hora_punta` de Lima.
    - Fricción **`BAJA`** si `pct_mov < umbral_movimiento_llamada_pct` y sin firma GPS de congestión (respetando telemetría de conductores nocturnos).
  - Selección de franja: prioriza bloques con fricción `BAJA`, menor `pct_mov`, desempate a favor de bloques fuera de `bloques_hora_punta` (`11:00-14:00`, `14:00-17:00`) y luego orden cronológico.
  - Canal: `LLAMADA_PREVENTIVA` solo si `nivel_friccion_vial == "BAJA"`, `pct_mov < umbral_movimiento_llamada_pct` y confianza `ALTA` ($\ge 5$d) o `MEDIA` (`2–4`d); en caso contrario `WHATSAPP_CORTO_1_DIGITO`.

### 6. Contratos JSON congelados (`schema_version: "1.5"`)
- **`alertas_cobranza.json`** (único archivo para los 492 Contratos; se elimina la emisión de `contratos_protegidos.json`):
  - Raíz: `schema_version: "1.5"`, `fecha_corte`, `items` (492 elementos ordenados por riesgo).
  - Cada item incluye exactamente las claves de v1.7: `id_contrato`, `codigo_unidad`, `numero_cuota_proxima`, `tramo_antiguedad`, `probabilidad_atraso`, `en_top_20`, `alerta_invisible_gps`, `protegido`, `motivo_proteccion`, `carril_triage`, `arquetipo_id`, `arquetipo_etiqueta`, `prioridad`, `tono_gestion`, `estado_gps`, `bloqueo_activo`, `dias_sin_senal_7d`, `resumen_pagos`, `pulso_operativo`, `contacto_optimo`, `resiliencia`, `guia_servicios_millennium`, `motivos_negocio`, `meta_rescate`, `opciones_rescate`.
- **`resumen_modelo.json`**:
  - Raíz: `schema_version: "1.5"`, `fecha_corte_inferencia`, `regla_negocio_activa`, `modo_pipeline`, `total_contratos_evaluados` (`492`), `total_cuotas_evaluadas` (`984`), `contratos_top_20`, `alertas_invisibles_gps`, `escudo_antifriccion` (`cuotas_prepagadas_csv_cero`, `contratos_prepagado_total`, `contratos_prepagado_parcial_sem45`, `contratos_silencio_gps_tecnico`), `metricas_validacion` (incluyendo `recall_top20_nuevos_*` y `uplift_*`), `distribucion_carriles` (`SALUD_ACTIVO`, `ESTRES_FLUJO`, `TELEMETRIA_CONTROL`), `hallazgo_bonus` y `delta_cambio_regla` (campo adicional compatible para cambio de regla en vivo).

### 7. Validador QA actualizado
- El módulo de auditoría valida estrictamente `schema_version == "1.5"`, presencia de 492 Contratos unificados en `alertas_cobranza.json`, ausencia de `contratos_protegidos.json` obsoleto, invariantes del Escudo (`en_top_20 == False` para `PREPAGADO_TOTAL` y `SILENCIO_GPS_TECNICO`), invariantes de `contacto_optimo` (`pct_tiempo_en_movimiento_franja` no nulo cuando hay ventana confiable y nulo cuando no), ausencia de `NaN` o campos PII (`lat`, `lng`, `address`), y validez del CSV de 492 filas.

## Testing Decisions

### Qué hace una buena prueba aquí
- Probar exclusivamente **comportamiento externo observable** (salidas del pipeline, contratos JSON, CSV generado, métricas de validación y resultados del validador QA), sin acoplarse a funciones auxiliares internas ni a detalles privados de implementación.

### Costuras (*seams*) de prueba propuestas (2 costuras de alto nivel)
1. **Costura 1 — Pipeline y Validador QA de punta a punta (costura principal):** ejecutar el pipeline completo sobre datos sintéticos y reales (en modos `BASELINE_SOLO_PAGOS` y `PAGOS_Y_GPS`) y pasar las salidas por el validador QA, verificando el CSV de 492 filas, los dos JSON `schema_version: "1.5"`, `Recall@20% Global` + `Nuevos Episodios`, `delta_cambio_regla` y cumplimiento de privacidad.
2. **Costura 2 — Frontera de Triage y Capa Post-Modelo:** invocar la construcción de triage sobre escenarios controlados que cubran todos los casos borde de negocio:
   - `UNIDAD_BLOQUEADA` enrutada a `TELEMETRIA_CONTROL` (nunca `SALUD_ACTIVO`).
   - `PREPAGADO_TOTAL` y `SILENCIO_GPS_TECNICO` excluidos de `en_top_20`, frente a `PREPAGADO_PARCIAL_SEM45` protegido pero evaluado en `en_top_20`.
   - Semáforo de Fricción Vial híbrido: conductor estacionado en hora punta de Lima $\rightarrow$ `BAJA` + `LLAMADA_PREVENTIVA`; conductor con congestión GPS (`1–15 km/h` / `idle_duration` / `Frenado brusco`) o movimiento en hora punta $\rightarrow$ `ALTA` + `WHATSAPP_CORTO_1_DIGITO`; silencio técnico prolongado $\rightarrow$ `SIN_VENTANA_CONFIABLE`.
   - `resiliencia` condicional al par `(segmento_antiguedad, arquetipo_id)` y `guia_servicios_millennium.requiere_verificacion_crm == True`.

### Módulos cubiertos y arte previo
- Se actualizarán y ampliarán las suites existentes de pipeline, features GPS/uplift, triage/serving, pilares diferenciadores y validador QA, manteniendo la ejecución completa en `pytest -q` rápida y determinista.

## Out of Scope

- Modificar el backend FastAPI (`api/` o `backend/`), agregar autenticación Bearer o modificar el workflow de despliegue de Azure App Service (`.github/workflows/`), que pertenecen a Rol 1.
- Descargar datos desde `millenniumtracker.com` o implementar el script de ingesta (`ingesta/`), que pertenecen a Rol 1.
- Integrar APIs externas de tráfico en tiempo real (Google Maps) o mapas con coordenadas.
- Construir vistas de Frontend (`frontend/` o `web/`).
- Subir datos reales (`data/`, `outputs/`, `*.xlsx`, `*.parquet`) al repositorio Git.

## Further Notes

### Checklist de integración para compartir con Rol 1 (Azure App Service — `millennium-api-hackcis`)
1. Crear `requirements.txt` en la raíz del repositorio (o ajustar el workflow de Azure) porque el build actual ejecuta `pip install -r requirements.txt` y falla por archivo inexistente.
2. Reemplazar el esqueleto v0.1.0 de la API en `main` por el backend FastAPI `schema_version: "1.5"` con autenticación Bearer obligatoria (`401` sin token) leyendo `MILLENNIUM_DATA_DIR`.
3. Configurar en Azure App Settings: `MILLENNIUM_DATA_DIR=/home/data/serving`, `DEMO_USER`, `DEMO_PASSWORD`, `DEMO_SECRET_TOKEN` y `CORS_ORIGINS`.
4. Recibir de Rol 2 por canal privado `alertas_cobranza.json` y `resumen_modelo.json` y subirlos al almacenamiento privado de Azure (`/home/data/serving/`), manteniendo `mocks/` sintéticos en Git solo como fallback.
