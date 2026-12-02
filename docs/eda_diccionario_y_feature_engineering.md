# EDA, Diccionario de Datos e Ingeniería de Características — Gosti (Millennium)

**Proyecto:** Gosti (*Del volante a la cuota* — HACK[CIS] UNI 2026)  
**Corte de pagos:** `2026-11-01` · **Corte GPS E1:** `2026-10-31` · **Corte GPS E2:** `2026-11-08`  
**Cumplimiento (Ley N.° 29733):** Cero datos individuales, credenciales ni coordenadas (`lat`, `lng`, `address`) incluidos en este documento.

---

## 1. Diccionario de Datos de Entrada (Fuentes Crudas)

### 1.1. Historial de Cuotas y Pagos (`millennium-cuotas-y-pagos-1nov.xlsx`, hoja `Cuotas y pagos`)
`5,457` filas (`498` contratos únicos). Toda reconstrucción histórica al corte `t` aplica `snapshot_as_of(df, t)` ocultando pagos posteriores a `t`.

| Columna original | Columna normalizada | Tipo | Descripción y regla de negocio |
|---|---|---|---|
| `Código de cliente` | `codigo_cliente` | `str` | Identificador único del contrato (`CLIxxxxx`). Llave de Entregable 1. |
| `Código de unidad (API)` | `codigo_unidad` | `str` | Código del vehículo en la API de Millennium Tracker. |
| `N° de cuota` | `num_cuota` | `int` | Número secuencial semanal de cuota (`1..N`), proxy directo de antigüedad. |
| `Fecha esperada de pago` | `fecha_esperada` | `datetime` | Vencimiento programado de la cuota. |
| `N° de pagos` | `num_pagos` | `int` | Cantidad de abonos necesarios para completar la cuota (`> 1` indica fragmentación). |
| `Fecha del primer pago` | `fecha_primer_pago` | `datetime` | Fecha del primer abono recibido (`NaT` si no tiene abonos). |
| `Fecha en que se completó` | `fecha_completo` | `datetime` | Fecha de cierre total de la cuota (`NaT` si sigue abierta al `2026-11-01`). |
| `Días hasta el primer pago` | `dias_primer_pago` | `float` | `fecha_primer_pago - fecha_esperada` (negativo = adelantado). |
| `Días de atraso (hasta completar)` | `dias_atraso` | `float` | Variable objetivo base (`>= 7` días define mora severa). |
| `Comentario` | `comentario` | `str` | `Refinanciada` (`24`), `Fraccionada (acuerdo de pago), completada` (`123`), `Fraccionada (acuerdo de pago), en curso al 1 nov` (`123`). |

### 1.2. Telemetría Vehicular (`gps_tramos.parquet` + `gps_tramos_sem_nov2_8.parquet`)
`3,052,520` filas en E1 (`2026-09-01` a `2026-10-31`) y `560,959` filas en E2 (`2026-11-02` a `2026-11-08`). Todos los timestamps se normalizan a `America/Lima` (`UTC-5`).

| Columna | Tipo | Descripción y tratamiento de calidad |
|---|---|---|
| `codigo_unidad` | `str` | Identificador de la unidad monitoreada. |
| `fecha_lima` / `timestamp_inicio_lima` | `str` | Fecha y hora de inicio del tramo en `America/Lima`. |
| `status_tramo` | `str` | Estado del tramo: `drive` (`463,028`), `stop` (`469,059`), `event` (`2,120,433`). |
| `distancia_km` | `float` | Distancia recorrida; se excluyen tramos contaminados por `gps_spike` o velocidad anómala (`> 140 km/h`). |
| `duracion_mov_seg` / `duracion_detenido_seg` | `float` | Segundos en movimiento o detenido por tramo. |
| `velocidad_prom_kmh` / `velocidad_max_kmh` | `float` | Velocidad promedio y máxima del tramo. |
| `bateria_ext_min_v` / `bateria_int_min_v` | `float` | Voltaje mínimo de batería externa del vehículo e interna del rastreador. |
| `potencia_senal_prom_pct` | `float` | Calidad promedio de señal celular/satelital (`%`). |
| `bloqueo_activo` | `bool` | Indicador de bloqueo remoto activo en la unidad. |

### 1.3. Eventos GPS (`gps_eventos.parquet` + `gps_eventos_sem_nov2_8.parquet`) y Log (`ingesta_log*.json`)
`2,551,172` eventos en E1 y `501,095` en E2. Se cruzan con `ingesta_log` para distinguir errores HTTP (`404`/`409`/`422`) de silencio real de la unidad (`null ≠ 0`).
- **Eventos de salud:** `Bateria Baja`, `Crash Detection`.
- **Conducción riesgosa:** `overspeed`, `frenado brusco`.
- **Desconexión física real vs. ruido:** `Energía Externa Desconectada` / `unplugged` (`318` eventos reales en E1) frente a `Posible Manipulacion` (`1,507,312` eventos de ruido frecuente).
- **Otros:** `night_driving`, `stop_duration`, `offline_duration`, `gps_spike`, `Error de Satelite`.

---

## 2. Análisis Exploratorio de Datos (EDA) — Hallazgos Cuantitativos sin Leakage

Todas las métricas por cuota se calcularon en ventanas **estrictamente anteriores al vencimiento** (`[-14d, -1d]` y `[-7d, -1d]`) y `<= 2026-11-01` (o `<= 2026-11-08` para E2).

1. **Caída relativa propia vs. volumen absoluto (`n = 2,238` cuotas con GPS, tasa base `17.87%`):**
   - Los umbrales absolutos de bajo kilometraje **no discriminan** (`km_7d < 50`: `17.23%`, lift `0.96x`; `mov_h_7d < 2.0h`: `16.05%`, lift `0.90x`).
   - En cambio, la **caída relativa respecto a la línea base 30d del propio conductor** sí predice mora:
     - `var_km_7_vs_base30 <= -30%` (`n=260`): **`26.92%`** de atraso (**lift `1.51x`**).
     - `var_km_7_vs_base30 <= -50%` (`n=113`): **`29.20%`** (**lift `1.63x`**).
     - En cuotas de segunda semana (`n=849` elegibles), `caida <= -50%` alcanza **`17.50%`** vs. `6.36%` base (**lift `2.75x`**) y `delta_dias_act <= -2` alcanza **`15.79%`** (**lift `2.48x`**).
2. **Secuencia de deterioro en transiciones limpias (`n = 70` contratos que pasan de al día a atraso `>=7d`):**
   - Primero aparece el **desorden de rutina horaria** en semanas `W-3` / `W-2` (`shift L1 = 0.12–0.14` vs. `W-4`), antes de que se desplome el volumen de kilómetros en `W-1` (mediana `-9.62%`, P25 `-35.53%`).
3. **Hallazgo Estructural (Bonus) · Descalce de Cobro vs. Ciclo Semanal GPS (`29,232` unidad-días):**
   - La flota recorre **`+19%` más km en Vie–Dom** (`134.2 – 148.3 km/d`) que en Lun–Jue (`123.8 – 126.5 km/d`).
   - Las cuotas cuyo vencimiento cae en **Viernes** (`n=849`, antes del pico de caja) presentan **`20.26%`** de atraso `>=7d` (`1.76×` más) frente a **`11.51%`** en **Lunes** (`n=252`, justo post-pico).
4. **Cruce 2×2 · Pago Fragmentado × Caída GPS (`<= -25%`):**
   - Normal + GPS sano (`n=1,835`): **`14.66%`**
   - Normal + Caída GPS (`n=302`): **`21.52%`** *(Alertas invisibles detectadas por telemetría)*
   - Fragmentado (`>1` pago) + GPS sano (`n=55`): **`78.18%`** *(siguen manejando ~`135 km/d`: estrés de liquidez)*
   - **Fragmentado + Caída GPS (`n=16`):** **`100.0%`** de atraso `>=7d`.
5. **Calidad de señal GPS (`n = 277` caídas aparentes `>= 30%` si se imputara `0`):**
   - **`78.70%`** (`n=218`) son pausas reales de operación (`26.61%` atraso).
   - **`10.47%`** (`n=29`) son casos mixtos con huecos y caída (`34.48%` atraso).
   - **`10.83%`** (`n=30`) son **cortes puros de transmisión** (`20.0%` atraso). Separar silencios técnicos (`null ≠ 0`) eleva el `Recall@20%` univariado GPS de `25.13%` a `25.63%`.
6. **Refinanciadas (`n=24`) vs. Futuras Prepagadas (`n=15`):**
   - `Refinanciada`: colapso operativo previo severo (`33.47 km/d` mediana, `-69.74%` vs. base 30d, `2.0` días activos/sem).
   - Futuras prepagadas: menor uso (`47.82 km/d`), liquidez externa; se protegen en `0.0` bajo el Escudo Anti-Fricción.

---

## 3. Ingeniería de Características (Diccionario de Features)

### Bloque A — Historial de Pagos (`20` features en `ml/features_pagos.py`)
Calculadas estrictamente con `snapshot_as_of(df_clean, cutoff)`:
- `antiguedad_cuota`, `tramo_antiguedad_code`, `num_cuotas_hist`: madurez del contrato (`1–12`, `13–26`, `27–52`, `53+`).
- `ratio_pagos_fragmentados_30d`, `pagos_parciales_ultima_cuota`, `cuotas_fraccionadas_30d`, `flag_fraccionada_en_curso`: intensidad de fraccionamiento y pagos parciales recientes.
- `atraso_ultima_cuota_dias`, `atraso_prom_4s_dias`, `atraso_max_4s_dias`, `atraso_std_hist_dias`, `tendencia_atraso_4s`: nivel, pico, volatilidad y pendiente del atraso.
- `racha_puntual_semanas`, `cuotas_impagas_abiertas`, `cuotas_atraso_ge7_hist`, `ratio_atraso_ge7_hist`, `dias_primer_pago_ultima_cuota`: persistencia de mora vs. puntualidad.
- `cuotas_futuras_prepagadas`, `cuotas_futuras_con_pago`, `flag_cuota_prepagada`: cobertura anticipada (alimenta el Escudo Anti-Fricción).

### Bloque B — Pulso Operativo GPS (`9` features en `ml/features_gps.py`)
- `km_diarios_7d`, `km_diarios_base_30d`, `variacion_km_pct`: ritmo reciente vs. línea base propia (en `NaN` si `SIN_SENAL`).
- `horas_activas_7d`, `ratio_horas_7d_30d`, `dias_trabajados_7d`, `ratio_detenido_vs_mov_7d`: intensidad laboral y tiempo improductivo.
- `conteo_night_driving_14d`, `variacion_franja_horaria_7d`: cambio en conducción nocturna y desplazamiento L1 de bloques horarios (`08–11`, `11–14`, `14–17`, `17–19`).

### Bloque C — Salud del Activo (`6` features)
- `max_parada_horas_7d`, `bateria_ext_min_7d`, `delta_bateria_ext`: parada prolongada y caída de voltaje.
- `conteo_eventos_salud_14d`, `conteo_conduccion_riesgosa_14d` (*Top #7 en E2*), `flag_bloqueo_activo_7d`.

### Bloque D — Integridad de Telemetría (`5` features + auxiliar `conteo_desconexion_14d`)
- `dias_sin_senal_7d`, `dias_sin_senal_30d`, `max_offline_horas_14d`: continuidad de transmisión.
- `conteo_manipulacion_14d` (*Top #9 en E2*), `conteo_falla_tecnica_gps_14d`, más `conteo_desconexion_14d` (auxiliar de triage para aislar `Energía Externa Desconectada` / `unplugged` del ruido de `Posible Manipulacion`).

### Extras de Granularidad por Cuota (`8` features en `ml/train_cuota.py`)
- `n_cuota`, `dias_hasta_vencimiento`, `horizonte_semana` (1 vs. 2), `dia_semana_vencimiento`, `cuota_ya_pagada_al_corte`, `cuota_tiene_pago_parcial_al_corte`, `cuota_h1_prepagada`, `cuota_h1_tiene_pago`.

---

## 4. Validación Temporal y Desempeño del Modelo

- **Algoritmo:** `LGBMClassifier(objective="binary", n_estimators=150, learning_rate=0.04, num_leaves=15, max_depth=4, min_child_samples=25, subsample=0.8, colsample_bytree=0.8, reg_alpha=1.0, reg_lambda=2.0)` con manejo nativo de `NaN` y probabilidades calibradas a la tasa base real (sin `is_unbalance` artificial).
- **Esquema de validación:** *Rolling-Origin* semanal sobre los 4 cortes maduros (`2026-09-20` a `2026-10-11`, evaluando en `2026-09-27`, `2026-10-04`, `2026-10-11`; `n = 1,494` evaluaciones en E1 y `2,348` en E2).

| Métrica Out-of-Time | E1 Solo Pagos | **E1 Pagos + GPS** | E2 Cuota (`t+7d` al `8 nov`) |
|---|---|---|---|
| **Accuracy** (umbral `0.50`) | `86.21%` | **`86.41%`** | — |
| **Precision / Recall / F1** (`0.50`) | `81.28%` / `67.67%` / `0.7386` | **`81.44%` / `68.37%` / `0.7434`** | — |
| **ROC-AUC** | `0.8729` *(pipeline `0.8737`)* | **`0.8794`** *(pipeline **`0.8801`**)* | **`0.8662`** *(vs. `0.8500` baseline)* |
| **PR-AUC** (azar `0.288`) | `0.7785` | **`0.7846`** | — |
| **Brier Score** (calibración) | `0.1089` | **`0.1093`** | — |
| **Recall@20% Global** | `59.04%` | **`59.02%`** | **`69.45%`** |
| **Recall@20% Nuevos Episodios** | `58.46%` | **`58.92%`** (`+0.46 pp`) | — |
