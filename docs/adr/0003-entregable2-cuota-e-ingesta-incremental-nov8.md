# Doble entregable (Contrato vs. Cuota) e ingesta incremental GPS 2–8 nov

Status: accepted

Ante el cambio de regla del 30 de noviembre, el repositorio debe reproducir el Entregable 1 (`predicciones_contrato.csv`, 492 Contratos) usando estrictamente datos `<= 2026-11-01` y, en paralelo, producir el Entregable 2 (`predicciones_cuota.csv`, 702 Cuotas de los 351 Contratos Elegibles que vencen del 2 al 15 de noviembre) aprovechando la semana adicional de telemetría GPS hasta el `2026-11-08` sin re-descargar septiembre ni octubre.

## Decisión

1. **Aislamiento físico de la ingesta incremental:** `ingesta/fetch_gps.py` incorpora un modo incremental (`--incremental-nov8`) que consulta solo `2026-11-02` a `2026-11-08` sobre las 351 Unidades de `plantilla_predicciones_cuota.csv`, usa caché separado (`cache_gps_nov8/`) y escribe `gps_tramos_nov8.parquet`, `gps_eventos_nov8.parquet` e `ingesta_log_nov8.json` sin modificar los archivos originales de sept–oct.
2. **Entrenamiento filtrado a Contratos Elegibles y modelo unificado por Cuota:** El modelo del Entregable 2 aplica en cada corte histórico el mismo filtro de exclusión de Contratos en Mora al Corte (cuota con `fecha_esperada <= corte - 7d` sin completar, incluidas `Refinanciada`) y entrena un único LightGBM sobre filas `(Contrato Elegible, Cuota)` con `horizonte_semana` (1 vs. 2), manteniendo calibración comparable para el ranking global de Recall@20% y forzando `0.0` en Cuotas prepagadas al corte.
3. **Alineación temporal GPS a `t + 7d`:** Cuando existen datos GPS hasta el `2026-11-08`, el pipeline del Entregable 2 calcula features GPS al corte `t + 7d` tanto en inferencia (`1 nov -> 8 nov`) como en los cortes históricos maduros (`t <= 11 oct -> t + 7d <= 18 oct <= 1 nov`), haciendo fallback automático a `t` o a Solo Pagos si aún no están disponibles los Parquet.
4. **Enriquecimiento aditivo del Serving v1.5:** La consola operativa mantiene **Contrato** (492 ítems) como entidad raíz para no romper Backend/Frontend, añadiendo `prediccion_cuotas` por Contrato en `alertas_cobranza.json` y el bloque `entregable_2_cuota` en `resumen_modelo.json`.

## Consecuencias

- Entregable 1 queda protegido física y lógicamente contra fuga de datos de la semana 2–8 nov.
- La ingesta incremental ahorra ~29% de llamadas al rate limit compartido y nunca re-descarga sept–oct.
- El equipo puede cuantificar en validación *rolling-origin* el impacto real de Solo Pagos vs. Pagos + GPS(`t`) vs. Pagos + GPS(`t+7d`) sobre el universo exacto de Contratos Elegibles.
