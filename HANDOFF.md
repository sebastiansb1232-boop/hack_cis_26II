# Handoff — Estado Actual y Guía para Retomar (Rol 2: Data & ML)

**Última actualización:** 30 de noviembre de 2026  
**Rama activa:** `data/ml`  
**Último commit:** `aa0f50d` (*Implement v1.2 differentiating pillars: contacto_optimo, resiliencia, and delta_cambio_regla*)  
**Privacidad (Ley N.° 29733):** Ningún dato real (`data/`, `outputs/`, `*.xlsx`, `plantilla_predicciones.csv`) está en Git.

---

## 1. Qué ya está hecho y verificado

### Pipeline completo de Rol 2 (`ml/` + `config/`)
- **Limpieza Excel y anti-leakage:** `ml/clean_excel.py` y `ml/features_pagos.py` (Bloque A + `cuotas_pagadas`, `acuerdos_completados`, `dia_habitual_pago` estrictamente `<= fecha_corte`; `Refinanciada` excluida; `Fraccionada` modelada; prepagados forzados a `0.0`).
- **Ingeniería GPS (Bloques B, C, D + franjas comerciales):** `ml/features_gps.py` (`America/Lima`, filtro `gps_spike`, cruce contra `ingesta_log.json`, preservación estricta de `NaN`/`null` sin `.fillna(0)`, y 4 bloques comerciales `08:00-11:00`, `11:00-14:00`, `14:00-17:00`, `17:00-19:00` normalizados 2 h vs. 3 h).
- **Entrenamiento Baseline + Completo (Pagos + GPS):** `ml/train_validate.py` (`LGBMClassifier` con validación *rolling-origin* y cálculo automático de `uplift_puntos_porcentuales`).
- **Explicabilidad SHAP + 3 Carriles + Escudo + Pilares Diferenciadores v1.2:** `ml/explain_and_triage.py` (SHAP Top 3 legibles, `TELEMETRIA_RIESGO` > `SALUD_ACTIVO` > `ESTRES_FLUJO`, Escudo `PREPAGADO` + `SILENCIO_GPS_TECNICO`, `meta_rescate`, `contacto_optimo` Seguridad Vial y `resiliencia` Patrimonio en Juego).
- **Reglas parametrizables:** `config/reglas_cobranza.json` + `ml/config_loader.py` (Pydantic v2).
- **Exportación `v1.2`, Delta en vivo y Auditoría QA:** `ml/export_artifacts.py` (`alertas_cobranza.json`, `contratos_protegidos.json`, `resumen_modelo.json` con `delta_cambio_regla`), `ml/run_pipeline.py` y `ml/validate_outputs.py`.

### Resultados verificados en la última corrida real (`BASELINE_SOLO_PAGOS`)
- **Suite de pruebas (`pytest -q`):** `11 passed` (`17.91 s`).
- **Tiempo end-to-end (`python ml/run_pipeline.py`):** `9.05 s` (`< 60 s`).
- **Métricas *rolling-origin* Baseline (Solo Pagos):**
  - `Recall@20%`: **0.5904** (59.04%) — folds: `0.5745`, `0.5845`, `0.6122`.
  - `ROC-AUC`: **0.8737**.
- **Artefactos locales generados y validados (`validate_outputs.py` $\rightarrow$ `ok: true`):**
  - `outputs/evaluacion_predicciones.csv`: `492` filas alineadas a `plantilla_predicciones.csv`.
  - `data/serving/alertas_cobranza.json`: `490` alertas (con `contacto_optimo` y `resiliencia` listos para Frontend).
  - `data/serving/contratos_protegidos.json`: `2` contratos `PREPAGADO` (`0.0`).
  - `data/serving/resumen_modelo.json`: esquema `v1.2` completo.

---

## 2. Comandos rápidos para retomar

```bash
git checkout data/ml
pytest -q                          # Debe pasar: 11 passed
python ml/run_pipeline.py          # Detecta automáticamente GPS en data/raw/ si existen
python ml/validate_outputs.py      # Auditoría v1.2 + CSV + Ley 29733
```

---

## 3. Qué falta por hacer (en orden de prioridad)

### Prioridad 1 — Activar el modelo completo `PAGOS_Y_GPS` (esperando insumos de Rol 1)
- [ ] Recibir de **Rol 1 (Backend/Ingesta)** y colocar en `data/raw/`:
  - `data/raw/gps_tramos.parquet`
  - `data/raw/gps_eventos.parquet`
  - `data/raw/ingesta_log.json`
- [ ] Ejecutar `python ml/run_pipeline.py` y verificar en `data/serving/resumen_modelo.json`:
  - `modo_modelo == "PAGOS_Y_GPS"`
  - `uplift_puntos_porcentuales > 0` sobre el `59.04%` del baseline.
  - Distribución real en los 3 carriles (`TELEMETRIA_RIESGO`, `SALUD_ACTIVO`, `ESTRES_FLUJO`) y `SILENCIO_GPS_TECNICO` en el Escudo.

### Prioridad 2 — Cambio de regla en vivo y sincronización con Rol 4 (Negocio & QA)
- [ ] Actualizar `config/reglas_cobranza.json` con los umbrales, guiones y el **cambio de regla en vivo** anunciado por Millennium.
- [ ] Re-ejecutar `python ml/run_pipeline.py` y confirmar que `delta_cambio_regla` en `resumen_modelo.json` refleje el impacto operativo exacto.
- [ ] Confirmar con Rol 4 que el entregable `outputs/evaluacion_predicciones.csv` respeta las **492 filas** de `plantilla_predicciones.csv`.

### Prioridad 3 — Hallazgo Bonus y material para el pitch
- [ ] Crear `notebooks/eda_y_bonus.ipynb` con los datos reales de GPS para validar la **Paradoja de la Antigüedad** (mora 2.5x en cuotas `53+` vs. señales de `stop_duration`/`Bateria Baja`/`Crash Detection`) y generar gráficas de uplift.
- [ ] Poblar `hallazgo_bonus` en `resumen_modelo.json`.

### Prioridad 4 — Integración end-to-end con Backend (Rol 1) y Frontend (Rol 3)
- [ ] Compartir `data/serving/*.json` (por canal privado seguro, nunca por Git) con Rol 1 y verificar *smoke tests* de FastAPI (`200 OK`) incluyendo filtros `franja` y `canal`.
- [ ] Probar en vivo con Rol 3 las pestañas de **Agenda en Vivo** (`Llamar AHORA | 08-11 | 11-14 | 14-17 | 17-19 | Solo WhatsApp`).

### Prioridad 5 (Opcional — pulido menor del último `/code-review`)
- [ ] Bloquear explícitamente `contacto_optimo` a `SIN_VENTANA_CONFIABLE` cuando `max_offline_horas_14d >= offline_tecnico_horas` (y añadir test).
- [ ] Validar en `ml/validate_outputs.py` que `pct_tiempo_en_movimiento_franja` no sea `null` cuando `franja_horaria != "SIN_VENTANA_CONFIABLE"`.
- [ ] Incluir cuotas futuras ya pagadas al corte (`pagada_al_corte == True`) en `cuotas_pagadas` si se desea contarlas en `resiliencia`.

---

## 4. Documentos de referencia en el repositorio

- `specdata.md` — Especificación técnica original del Rol 2.
- `docs/spec_pilares_diferenciadores_v1_2.md` — Spec detallado de `contacto_optimo`, `resiliencia` y `delta_cambio_regla`.
- `docs/resultados_entrenamiento_modelo.md` — Reporte cuantitativo del entrenamiento Baseline y matriz de cumplimiento.
