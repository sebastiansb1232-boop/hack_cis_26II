# El Dorado y Asociados — Arquitectura de comunicación frontend $\leftrightarrow$ backend y pipeline batch ML

**Versión:** 1.7 (Actualizada al código vigente) — Cloud Privado Autorizado (Azure Blob + App Service + Render) + Login Obligatorio + Semáforo de Fricción Vial + `nivel_severidad` + Mapa Histórico Bajo Demanda (`schema_version: "1.5"`) — 2 de diciembre de 2026  
**Destino en el repositorio:** `docs/arquitectura_frontend_backend_y_contratos_v1_7_millennium.md`

---

## 1. Idea central — Arquitectura ligera de Hackathon con cumplimiento Ley N.° 29733

Este documento define el contrato técnico autocontenido entre los 4 roles (**Backend/Ingesta**, **Data & ML**, **Frontend** y **Negocio/QA**) bajo las condiciones oficiales confirmadas por Millennium el 29/11/2026:

1. **Únicamente 2 fuentes de datos reales.** El pipeline consume exclusivamente (a) `millennium-cuotas-y-pagos-1nov.xlsx` (o CSV derivado) y (b) `GET https://millenniumtracker.com/api/integrations/v1/code/{code}`. **No existe conexión a CRM interno, App Lizzo, WhatsApp API, APIs de tráfico de terceros ni streaming GPS en vivo.**
2. **Excel + caché de API en nube privada (nunca llamadas en vivo por clic).** El Excel y los artefactos procesados de la API se almacenan en el **volumen/disco privado** del backend en la nube. FastAPI **nunca** consulta `millenniumtracker.com` en tiempo de petición web (evita `429 too_many_requests` y latencia).
3. **Autenticación obligatoria en la demo cloud.** Por instrucción directa de Millennium, **ningún dato puede quedar visible solo con tener la URL**. Todos los endpoints de datos exigen Bearer Token obtenido vía `POST /api/v1/auth/login` (credenciales en variables de entorno `DEMO_USER` y `DEMO_PASSWORD`, nunca en Git).
4. **Contrato simplificado a 3 endpoints core + 2 JSON (`schema_version: "1.5"`).** El **Escudo Anti-Fricción** se integra como filtro (`solo_protegidos=true`) dentro de `alertas_cobranza.json` y `GET /api/v1/alertas`, reduciendo código de pegamento sin perder ninguna funcionalidad.
5. **Privacidad desde la ingesta y mapa histórico bajo demanda (Ley N.° 29733):** `lat`, `lng` y `address` se descartan en `gps_tramos.parquet`, `gps_eventos.parquet`, `alertas_cobranza.json` y `GET /api/v1/alertas` (cero mapas globales de flota). El mapa histórico con OpenStreetMap/Leaflet está habilitado **únicamente bajo demanda para uso interno autenticado** sobre una sola unidad seleccionada (`GET /api/v1/contratos/{id}?incluir_trayecto=true&dias=7|14`), alimentado desde `trayectos_horarios.parquet` en Azure Blob privado `serving/` (o disco local), al corte `2026-11-01`, sin direcciones ni coordenadas textuales y separando tramos tras silencios GPS. Al cerrar el evento se eliminan todos los datos de la nube y copias locales.

---

## 2. Flujo de datos y propiedad estricta de carpetas

```text
 Fuente Real 1: Integrations API v1            Fuente Real 2: Excel/CSV Cuotas y Pagos (1 nov)
   GET /api/integrations/v1/code/{code}                              │
   • Header: X-API-Key (solo en env var)                             │
   • Batch 30-40 req/min; UTC -> America/Lima; sin lat/lng/address   │
        │                                                            │
        ▼ (Rol 1: ingesta/fetch_gps.py)                              │
  data/raw/gps_tramos.parquet + gps_eventos.parquet + ingesta_log    │
        └──────────────────────────────┬─────────────────────────────┘
                                       ▼ (Rol 2: ml/run_pipeline.py)
                    Motor ML Batch (<= 2026-11-01) ◄── config/reglas_cobranza.json (Rol 4)
                      • Baseline Solo Pagos vs Pagos+GPS (Global + Nuevos Episodios)
                      • Capa Post-Modelo: contacto_optimo (Fricción Vial + candado >= 5d),
                        resiliencia condicional, guia_servicios_millennium (CRM checklist)
                        y Escudo Anti-Fricción (2 totales / 10 parciales / técnicos)
                                       │
                    ┌──────────────────┴──────────────────┐
                    ▼                                     ▼
     outputs/evaluacion_predicciones.csv        [Volumen Privado Cloud: data/serving/]
       (984 filas; 0.0 en 14 prepagadas)          • alertas_cobranza.json (492 contratos)
                                                  • resumen_modelo.json
                                                          │
                                                          ▼ (Rol 1: backend/app/main.py)
                                               Backend FastAPI Cloud (Login + 3 Endpoints Core)
                                                 • Auth Bearer obligatorio (401 sin login)
                                                 • Filtros: carril, franja, canal, solo_protegidos
                                                 • Gestión humana en memoria (opcional)
                                                          │ HTTPS JSON /api/v1/...
                                                          ▼ (Rol 3: frontend/src/api/client.ts)
                                               Frontend Cloud (Login -> Consola Triage)
                                                 • Agenda Priorizada (Prioridad alta | 08-19 | WA)
                                                 • 3 Carriles + Pestaña Escudo + Uplift
```

| Carpeta / Artefacto | Único escritor | Consumidores |
| :--- | :--- | :--- |
| `ingesta/fetch_gps.py`, `ingesta/fetch_trayectos.py`, `data/raw/gps_*.parquet`, `ingesta_log*.json` | Rol 1 (Backend & Ingesta) | Rol 2 (Data & ML) y Backend (`serving/trayectos_horarios.parquet`) |
| `config/reglas_cobranza.json`, `mocks/*.json` | Rol 4 (Negocio & QA) | Roles 1, 2 y 3 |
| `ml/**`, `predicciones/predicciones_contrato.csv` (492), `predicciones/predicciones_cuota.csv` (702), `data/serving/*.json` | Rol 2 (Data & ML) | Rol 1 (Backend) y Rol 4 (QA) |
| `app/backend/` (`main.py`, `storage.py`, `config.py`, `speech_llm.py`) | Rol 1 (Backend & Ingesta) | Rol 3 (Frontend) |
| `app/frontend/**` (Landing + Login + Consola Gosti) | Rol 3 (Frontend & Integración) | Usuario final / Jurado |

---

## 3. Contrato 1: Ingesta (`Integrations API v1`) $\rightarrow$ Data & ML

* **Endpoint:** `GET https://millenniumtracker.com/api/integrations/v1/code/{code}` (header `X-API-Key: mtk_...`, no usar `api_key` en query para evitar filtración en logs; formato `json`; `dato` se ignora).
* **Cuota compartida (`30–40 req/min`):** Aunque el límite oficial es `240 req/60 s`, es compartido entre los 22 equipos. Configurar ritmo conservador (`30–40 req/min`) y respetar `Retry-After` ante `429 too_many_requests`.
* **Validación de `time_window` (`desde` efectivo):** Verificar el campo `desde` efectivo de cada respuesta (`24h`, `7d` o `all` desde `2026-01-01 UTC`). Si la key recorta el inicio del rango, registrar cobertura incompleta en `ingesta_log.json` y **nunca** imputar los días faltantes como cero actividad.
* **Partición adaptativa y paginación real de eventos:** Solicitar `from=2026-08-31T00:00:00-05:00`, `to=2026-11-01T23:59:59-05:00`, `limit=2000`. Ante `422 range_too_large`, iniciar con ventanas de 14 días y reducir adaptativamente si vuelve a devolver `422`. Recordar que `eventos.count` solo cuenta la página actual (no el total global): iterar siempre hasta `hasMore == false` y deduplicar por `items[].id`.
* **Manejo estricto de errores:** Registrar en `ingesta_log.json` cualquier `404 code_not_found`, `409 code_not_unique`, `422`, `500` o `503` y omitir la unidad sin intentar emparejarla por heurísticas.
* **Zonas horarias:** `historial.items[].positions[].t` llega en `America/Lima`; `eventos.items[].time`, `desde` y `hasta` llegan en `UTC`. Todo se normaliza a `America/Lima` (`UTC-5`) antes del corte `2026-11-01 23:59:59-05:00`.

### 3.1. `data/raw/gps_tramos.parquet`

| Columna | Tipo | Regla estricta |
| :--- | :--- | :--- |
| `codigo_unidad` | `string` | `code` (6 letras + 4 números, 1 a 1 con el Excel/CSV). |
| `fecha_lima` | `date` | Fecha del tramo en `America/Lima`. |
| `timestamp_inicio_lima` | `datetime` | Inicio del tramo en `America/Lima` (para clasificar bloques `08-11`, `11-14`, `14-17`, `17-19`). |
| `status_tramo` | `string` | `drive`, `stop` o `event`. |
| `distancia_km` | `float` | Distancia del tramo o delta de `Odómetro Total` (`"628 km"` $\rightarrow$ `628.0`); excluir `gps_spike`. |
| `duracion_mov_seg` | `float` | Segundos en movimiento (`status == "drive"` o `Movimiento == "ON"` y `s > 0`; **no usar `Encendido`**). |
| `duracion_detenido_seg` | `float` | Segundos detenido (`status == "stop"`, umbral 180 s). |
| `velocidad_prom_kmh` | `float` | Promedio de `positions[].s` en `drive` (clave para detectar tráfico lento `1–15 km/h` en Fricción Vial). |
| `velocidad_max_kmh` | `float` | Máximo de `positions[].s` convertido a `float`. |
| `bateria_ext_min_v` | `float` | Mínimo de `Batería Ext` (`"14.07 v"` $\rightarrow$ `14.07`). |
| `bateria_int_min_v` | `float` | Mínimo de `Batería Int` (`"4.09 v"` $\rightarrow$ `4.09`). |
| `potencia_senal_prom_pct` | `float` | Promedio de `Potencia Señal` (`"100 %"` $\rightarrow$ `100.0`). |
| `puntos_validos_gps` | `int` | Puntos con `GNSS / GPS == "Con ubicación"` y `Satelites > 0`. |
| `bloqueo_activo` | `bool` | `True` si `sensores["Bloqueo"] == "ON"` (enruta a Carril 3 `UNIDAD_BLOQUEADA`). |

### 3.2. `data/raw/gps_eventos.parquet`

| Columna | Tipo | Regla estricta |
| :--- | :--- | :--- |
| `codigo_unidad` | `string` | `code`. |
| `event_id` | `string` | `items[].id` (deduplicado). |
| `timestamp_lima` | `datetime` | `items[].time` convertido de **UTC $\rightarrow$ `America/Lima`**. |
| `type` | `string` | `stop_duration`, `offline_duration`, `idle_duration`, `unplugged`, `plugged_in`, `night_driving`, `overspeed`, `gps_spike`, `custom`, etc. |
| `message_norm` | `string` | `items[].message` normalizado (`"Crash Detection"`, `"Bateria Baja"`, `"Frenado brusco"`, `"Aceleracion brusca"`, `"Energía Externa Desconectada"`, `"Posible Manipulacion"`, `"Error de Satelite"`, etc.). |
| `duration_seconds` | `float` | `items[].duration_seconds`. |

*(Privacidad: `lat`, `lng` y `address` se descartan en ETL y jamás llegan a Parquet ni a `data/serving/`).*

---

## 4. Contrato 2: Taxonomía y candados de negocio congelados (`schema_version: "1.5"`)

* **Carril 1 (`SALUD_ACTIVO`):** `ALERTA_EVENTO_CRITICO` (`Crash Detection`), `CAIDA_SUBITA_ACTIVIDAD` (pagos al día + caída $> 40\%$ / `stop_duration` / `Bateria Baja`, siempre con `bloqueo_activo == False`).
* **Carril 2 (`ESTRES_FLUJO`):** `ESTRES_LIQUIDEZ` ($> 1$ pago parcial o `Fraccionada` con GPS activo normal), `RIESGO_INCUMPLIMIENTO` (atraso acumulado + caída operativa).
* **Carril 3 (`TELEMETRIA_CONTROL`):** `SILENCIO_GPS_RIESGO` (`offline_duration`/`unplugged`/`Posible Manipulacion` + atraso), `UNIDAD_BLOQUEADA` (`bloqueo_activo == True`).
* **Escudo Anti-Fricción (`protegido: true` dentro de `alertas_cobranza.json`):** `PREPAGADO_TOTAL` (2 contratos con `2/2` cuotas prepagadas), `PREPAGADO_PARCIAL_SEM45` (10 contratos con `1/2` cuota prepagada; sem. 46 activa), `SILENCIO_GPS_TECNICO` (sin señal pura al día en pagos).
* **Clasificación aditiva `nivel_severidad` (parametrizada en `config/reglas_cobranza.json`):** `ROJO` ($\ge 0.80$), `NARANJA` ($[0.65, 0.80)$), `AMBAR` ($[0.35, 0.65)$) y `VERDE` ($< 0.35$). Campo opcional/aditivo en `alertas_cobranza.json` (con inferencia automática de respaldo en `app/backend/storage.py`); nunca modifica `probabilidad_atraso` ni las columnas de los CSVs oficiales.
* **CSVs oficiales (`predicciones/` y `outputs/`):** Entregable 1 (`predicciones/predicciones_contrato.csv`, **492 contratos** según ADR-0001, con `0.0` forzado en los `2` contratos `PREPAGADO_TOTAL`) y Entregable 2 (`predicciones/predicciones_cuota.csv`, **702 cuotas** según ADR-0003 con ingesta incremental `2026-11-02` a `2026-11-08`).
* **Candado `contacto_optimo` (Franja Histórica + Semáforo de Fricción Vial, `08:00–19:00` Lima):**
  * `ALTA` ($\ge 5$ días con reporte válido en el bloque), `MEDIA` (`2–4` días), `< 2` días o `SIN_SENAL` $\rightarrow$ `SIN_VENTANA_CONFIABLE`, `pct_tiempo_en_movimiento_franja: null` y `WHATSAPP_CORTO_1_DIGITO`.
  * **Semáforo:** Si confianza `ALTA`/`MEDIA`, `< 20%` movimiento y sin firma de congestión (`1–15 km/h`, `idle_duration`, `Frenado brusco`) $\rightarrow$ sugerencia tentativa `LLAMADA_PREVENTIVA` (Verde). Si hay alta fricción/congestión $\rightarrow$ `WHATSAPP_CORTO_1_DIGITO` (Ámbar, guion copiable). Nunca implica disponibilidad en vivo ni autoriza llamar en movimiento.
* **Candado `resiliencia`:** `oferta_sugerida` condicional al par `(segmento_antiguedad, arquetipo_id)`.

---

## 5. Contrato 3: API Cloud Simplificada (`/api/v1` — Auth + 3 Endpoints Core)

### 5.1. Rutas del contrato

| Método y ruta | Auth | Parámetros / Body | Notas |
| :--- | :---: | :--- | :--- |
| `GET /api/v1/health` | Pública | — | `{"status": "ok", "schema_version": "1.5", "data_mode": "mock"\|"real"}` (sin datos sensibles). |
| `POST /api/v1/auth/login` | Pública | `{"username": "...", "password": "..."}` | Valida contra `DEMO_USER` y `DEMO_PASSWORD` (env vars). Devuelve `{"access_token": "...", "token_type": "bearer"}` o `401`. |
| `GET /api/v1/resumen` | **Bearer** | — | KPIs Top 20%, validación `Recall@20%` (**Global y Nuevos Episodios**), conteos del Escudo y Hallazgo Bonus. |
| `GET /api/v1/alertas` | **Bearer** | `?solo_top20=true&carril=&franja=&canal=&alerta_invisible=&solo_protegidos=&motivo_proteccion=&q=` | Lista de los 492 contratos ordenada por riesgo. Alimenta la **Agenda Priorizada**, los **3 Carriles** y la pestaña **Escudo Anti-Fricción** (`solo_protegidos=true`). |
| `GET /api/v1/contratos/{id_contrato}` | **Bearer** | `?incluir_trayecto=true&dias=7\|14` *(opcional)* | Ficha Triage completa (`nivel_severidad`, pulso operativo, `contacto_optimo`, `resiliencia`, `guia_servicios_millennium`, 3 motivos SHAP, `meta_rescate` y guiones neutrales copiables) + trayecto histórico bajo demanda para esa sola unidad desde `trayectos_horarios.parquet`. |
| `PATCH /api/v1/contratos/{id_contrato}/gestion` | **Bearer** | `{"estado": "contactado", "opcion_rescate": "...", "nota": "...", "agente": "Ana"}` | Persiste la gestión humana *Human-in-the-Loop* en SQLite (`GESTIONES_DB_PATH`, p. ej. `/home/data/gestiones.db` en Azure) o memoria RAM como fallback. |
| `POST /api/v1/contratos/{id_contrato}/speech-ia` | **Bearer** | `{"opcion_id": "...", "contexto_gestor": "...", "tono_objetivo": "..."}` | Propone un guion personalizado mediante `app/backend/speech_llm.py` (`DEEPSEEK_API_KEY` / `GEMINI_API_KEY` / `OPENAI_API_KEY` vía `urllib.request`) sin enviar PII ni coordenadas, acotado a opciones de rescate aprobadas y con fallback determinístico seguro. |
| `GET /api/v1/admin/status` | **Bearer** | — | Diagnóstico booleano de presencia de insumos en el contenedor privado `raw/` de Azure Blob. |
| `POST /api/v1/admin/reload` | **Bearer** | — | Recarga en caliente `alertas_cobranza.json`, `resumen_modelo.json` y caché de trayectos desde Azure Blob `serving/` (o disco) sin reiniciar App Service. |

### 5.2. Esquemas JSON congelados (`schema_version: "1.5"`)

#### A. `alertas_cobranza.json` (un único archivo para alertas y protegidos)

```json
{
  "schema_version": "1.5",
  "fecha_corte": "2026-11-01",
  "items": [
    {
      "id_contrato": "CLI10027",
      "codigo_unidad": "LRMFIB2429",
      "numero_cuota_proxima": 55,
      "tramo_antiguedad": "53+ (>12 meses)",
      "probabilidad_atraso": 0.84,
      "nivel_severidad": "ROJO",
      "en_top_20": true,
      "alerta_invisible_gps": true,
      "protegido": false,
      "motivo_proteccion": null,
      "carril_triage": "SALUD_ACTIVO",
      "arquetipo_id": "CAIDA_SUBITA_ACTIVIDAD",
      "arquetipo_etiqueta": "Caída súbita de actividad operativa",
      "prioridad": "ALTA",
      "tono_gestion": "Preventivo / Soporte",
      "estado_gps": "ACTIVO",
      "bloqueo_activo": false,
      "dias_sin_senal_7d": 0,
      "resumen_pagos": {
        "atraso_ultima_cuota_dias": 0,
        "pagos_parciales_ultima_cuota": 1,
        "cuotas_fraccionadas_30d": 0,
        "racha_puntual_semanas": 5,
        "cuotas_prepagadas_nov": 0
      },
      "pulso_operativo": {
        "km_diarios_7d": 52.4,
        "km_diarios_base_30d": 148.0,
        "variacion_km_pct": -64.6,
        "horas_activas_7d": 14.2,
        "dias_trabajados_7d": 3,
        "max_parada_horas_7d": 52.0,
        "eventos_salud_7d": ["stop_duration (>48h)", "Bateria Baja"]
      },
      "contacto_optimo": {
        "franja_horaria": "14:00-17:00",
        "canal_sugerido": "LLAMADA_PREVENTIVA",
        "nivel_friccion_vial": "BAJA",
        "pct_tiempo_en_movimiento_franja": 12.4,
        "dias_con_cobertura_franja": 11,
        "dia_habitual_pago": "Miércoles",
        "confianza_ventana": "ALTA"
      },
      "resiliencia": {
        "segmento_antiguedad": "VETERANO_53_PLUS",
        "cuotas_pagadas": 54,
        "acuerdos_completados": 2,
        "oferta_sugerida": "Acuerdo fraccionado exprés + revisión preventiva (alto patrimonio invertido)"
      },
      "guia_servicios_millennium": {
        "requiere_verificacion_crm": true,
        "servicios_a_verificar_en_crm": [
          "Verificar en CRM si el contrato aplica a Asistencia Vial 365 (paso de corriente)",
          "Verificar disponibilidad de cita en Taller / App Lizzo si el conductor confirma avería"
        ],
        "palanca_anti_ghosting": "Iniciar en tono de soporte operativo y validar elegibilidad en CRM antes de hablar de cuota."
      },
      "motivos_negocio": [
        "Unidad con >12 meses de uso (cuota 55) que registró una parada continua de 52 horas con GPS activo.",
        "Redujo 65% sus kilómetros diarios respecto a su promedio del último mes y presentó alerta de batería baja.",
        "Hoy está al día en pagos: alerta temprana detectada exclusivamente por telemetría GPS."
      ],
      "meta_rescate": {
        "resumen": "Brecha frente a su línea base puntual: 52.4 km/día actuales vs. 148.0 km/día habituales.",
        "km_base_puntual_diario": 148.0
      },
      "opciones_rescate": [
        {
          "id": "SOPORTE_OPERATIVO_PREVENTIVO",
          "etiqueta": "Contacto de soporte operativo (verificar taller / batería)",
          "guion_whatsapp": "Hola, notamos que tu unidad registró menos movimiento esta semana y una alerta de batería. ¿Tuviste algún inconveniente con el vehículo? Responde 1: Todo bien, 2: Necesito orientación de soporte/taller, 3: Ver opciones para mi cuota."
        }
      ]
    }
  ]
}
```

#### B. `resumen_modelo.json` *(métricas GPS en `null` hasta correr sobre los Parquet reales)*

```json
{
  "schema_version": "1.5",
  "fecha_corte_inferencia": "2026-11-01",
  "regla_negocio_activa": "R1_BASE",
  "modo_pipeline": "BASELINE_SOLO_PAGOS",
  "total_contratos_evaluados": 492,
  "total_cuotas_evaluadas": 984,
  "contratos_top_20": 98,
  "alertas_invisibles_gps": 0,
  "escudo_antifriccion": {
    "cuotas_prepagadas_csv_cero": 14,
    "contratos_prepagado_total": 2,
    "contratos_prepagado_parcial_sem45": 10,
    "contratos_silencio_gps_tecnico": 0
  },
  "metricas_validacion": {
    "esquema_validacion": "rolling_origin_semanal",
    "ventana_cortes_historicos": "2026-10-04 a 2026-10-18 (etiquetas observables al 2026-11-01)",
    "recall_top20_global_solo_pagos": 0.5904,
    "recall_top20_global_pagos_y_gps": null,
    "recall_top20_nuevos_solo_pagos": null,
    "recall_top20_nuevos_pagos_y_gps": null,
    "roc_auc_solo_pagos": 0.8737,
    "roc_auc_pagos_y_gps": null,
    "uplift_global_pp": null,
    "uplift_nuevos_episodios_pp": null
  },
  "distribucion_carriles": {
    "SALUD_ACTIVO": 0,
    "ESTRES_FLUJO": 98,
    "TELEMETRIA_CONTROL": 0
  },
  "hallazgo_bonus": {
    "titulo": "Paradoja de antigüedad (>12 meses) y señal temprana del pago fragmentado",
    "descripcion": "En el Excel/CSV oficial, la mora >=7d crece 2.5x tras el primer año (10.25% en cuotas 1–12 vs. 25.83% en cuotas 53+) y dividir una cuota en >1 pago multiplica el riesgo semanal de 18.56% a 46.55%. Cruce con eventos de la API GPS pendiente de completar tras la ingesta."
  }
}
```

---

## 6. Frontend: acceso autenticado (`frontend/src/api/client.ts`)

```ts
// frontend/src/api/client.ts
const BASE = import.meta.env.VITE_API_BASE ?? "/api/v1";
const TOKEN_KEY = "millennium_demo_token";

export class ApiError extends Error {
  constructor(public status: number, public code: string, detail: string) {
    super(detail);
  }
}

export const auth = {
  getToken: () => sessionStorage.getItem(TOKEN_KEY),
  setToken: (t: string) => sessionStorage.setItem(TOKEN_KEY, t),
  logout: () => sessionStorage.removeItem(TOKEN_KEY),
};

type Params = Record<string, string | boolean | undefined>;

async function request<T>(path: string, init: RequestInit = {}, params: Params = {}): Promise<T> {
  const qs = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== "")
      .map(([k, v]) => [k, String(v)])
  ).toString();
  const token = auth.getToken();
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
  const res = await fetch(`${BASE}${path}${qs ? `?${qs}` : ""}`, { ...init, headers });
  if (res.status === 401) {
    auth.logout();
    throw new ApiError(401, "UNAUTHORIZED", "Sesión requerida o expirada");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.code ?? "UNKNOWN", body.detail ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export const api = {
  login: async (username: string, password: string) => {
    const data = await request<{ access_token: string }>("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    auth.setToken(data.access_token);
    return data;
  },
  resumen: (signal?: AbortSignal) => request<ResumenModelo>("/resumen", { signal }),
  alertas: (
    filters: {
      solo_top20?: boolean;
      carril?: string;
      franja?: string;
      canal?: string;
      alerta_invisible?: boolean;
      solo_protegidos?: boolean;
      motivo_proteccion?: string;
      q?: string;
    },
    signal?: AbortSignal
  ) => request<AlertasResponse>("/alertas", { signal }, filters),
  contrato: (id: string, signal?: AbortSignal) => request<ContratoDetalle>(`/contratos/${id}`, { signal }),
  registrarGestion: (id: string, body: { estado: string; opcion_rescate?: string; nota: string; agente: string }) =>
    request<GestionResponse>(`/contratos/${id}/gestion`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
};
```

**Reglas UX vigentes en Frontend (`app/frontend/`):**
1. **Landing pública + Puerta de Login obligatoria:** Si `auth.getToken()` es `null`, se permite únicamente la Landing informativa (`LandingView.tsx`, sin llamadas a `/resumen` ni `/alertas`) y la pantalla de acceso (`LoginView.tsx`) con Usuario + Contraseña.
2. **Agenda Priorizada + Lupita de Semáforo (nunca "en vivo"):** 3 bandejas (`Por gestionar`, `Para luego`, `Protegidos`), filtros combinables (`Carril`, `Canal`, `Franja`, `Solo alerta GPS`, `Orden`), paginación y última columna sin título visible con botón de lupita por fila (y tarjeta móvil) que abre el modal flotante `"Semáforo del cliente"` con el badge `nivel_severidad` y el Semáforo de Contactabilidad. Mostrar siempre `Franja histórica sugerida · corte 01/11/2026`.
3. **Cero `null` como `0` y mapa histórico solo bajo demanda:** Mostrar badge **"Sin señal GPS. No asumir inactividad"** cuando `estado_gps === "SIN_SENAL"`, mostrar **"Pendiente de ingesta GPS"** mientras las métricas GPS estén en `null`, marcar el checklist de servicios como **"Verificar elegibilidad en CRM interno"**, y cargar el mapa histórico OpenStreetMap/Leaflet únicamente bajo demanda para una sola unidad seleccionada (`?incluir_trayecto=true&dias=7|14`).
4. **Separación visual `nivel_severidad` vs. Semáforo Anti-Ghosting:** `nivel_severidad` (`ROJO` / `NARANJA` / `AMBAR` / `VERDE`) se muestra con su propia insignia `.sev-badge` en `CarteraView.tsx`, `ClientActionRail.tsx` y la tarjeta flotante de `AgendaView.tsx`, diferenciada de las píldoras de contactabilidad (`Baja fricción` / `Alta fricción` / `Sin ventana GPS`).

---

## 7. Backend FastAPI Cloud con Login Obligatorio (`backend/app/main.py` — `schema_version: "1.5"`)

```python
# backend/app/main.py
import hmac, json, os
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import Depends, FastAPI, Header, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.getenv("MILLENNIUM_DATA_DIR", ROOT / "mocks"))
DATA_MODE = "mock" if DATA_DIR.name == "mocks" else "real"

# Credenciales y orígenes configurados SOLO por variables de entorno en el cloud (nunca en Git)
DEMO_USER = os.getenv("DEMO_USER", "")
DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "")
DEMO_SECRET_TOKEN = os.getenv("DEMO_SECRET_TOKEN", "")
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",") if o.strip()]

ESTADOS_VALIDOS = {"pendiente", "contactado", "ticket_tecnico", "reestructuracion", "devolucion_voluntaria", "descartado"}

def load_json(filename: str):
    path = DATA_DIR / filename
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}

RESUMEN = load_json("resumen_modelo.json")
ALERTAS = load_json("alertas_cobranza.json").get("items", [])
GESTIONES_MEM: dict[str, dict] = {}

class ApiError(Exception):
    def __init__(self, status: int, code: str, detail: str):
        self.status, self.code, self.detail = status, code, detail

class LoginPayload(BaseModel):
    username: str
    password: str

class GestionPayload(BaseModel):
    estado: str
    opcion_rescate: Optional[str] = None
    nota: str = ""
    agente: str = "Gestor Cobranzas"

app = FastAPI(title="Millennium Risk Triage API", version="1.5")
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_methods=["*"], allow_headers=["*"])

@app.exception_handler(ApiError)
async def handle_api_error(_: Request, e: ApiError):
    return JSONResponse(status_code=e.status, content={"code": e.code, "detail": e.detail})

@app.exception_handler(RequestValidationError)
async def handle_validation(_: Request, __: RequestValidationError):
    return JSONResponse(status_code=400, content={"code": "INVALID_PARAMETER", "detail": "Parámetros inválidos"})

def require_auth(authorization: Optional[str] = Header(default=None)):
    if not DEMO_SECRET_TOKEN:
        raise ApiError(500, "AUTH_NOT_CONFIGURED", "DEMO_SECRET_TOKEN no configurado en el servidor")
    if not authorization or not authorization.startswith("Bearer "):
        raise ApiError(401, "UNAUTHORIZED", "Token Bearer requerido")
    token = authorization.removeprefix("Bearer ").strip()
    if not hmac.compare_digest(token, DEMO_SECRET_TOKEN):
        raise ApiError(401, "UNAUTHORIZED", "Token inválido")

@app.get("/api/v1/health")
def health():
    return {"status": "ok", "schema_version": "1.5", "data_mode": DATA_MODE}

@app.post("/api/v1/auth/login")
def login(payload: LoginPayload):
    if not (DEMO_USER and DEMO_PASSWORD and DEMO_SECRET_TOKEN):
        raise ApiError(500, "AUTH_NOT_CONFIGURED", "Credenciales de demo no configuradas")
    ok_user = hmac.compare_digest(payload.username, DEMO_USER)
    ok_pass = hmac.compare_digest(payload.password, DEMO_PASSWORD)
    if not (ok_user and ok_pass):
        raise ApiError(401, "INVALID_CREDENTIALS", "Usuario o contraseña incorrectos")
    return {"access_token": DEMO_SECRET_TOKEN, "token_type": "bearer"}

@app.get("/api/v1/resumen", dependencies=[Depends(require_auth)])
def resumen():
    return RESUMEN

@app.get("/api/v1/alertas", dependencies=[Depends(require_auth)])
def listar_alertas(
    solo_top20: bool = True,
    carril: Optional[str] = None,
    franja: Optional[str] = None,
    canal: Optional[str] = None,
    alerta_invisible: Optional[bool] = None,
    solo_protegidos: Optional[bool] = None,
    motivo_proteccion: Optional[str] = None,
    q: Optional[str] = None,
):
    items = []
    for a in ALERTAS:
        contacto = a.get("contacto_optimo") or {}
        if solo_protegidos is True:
            if not a.get("protegido"): continue
            if motivo_proteccion and a.get("motivo_proteccion") != motivo_proteccion: continue
        else:
            if solo_top20 and not a.get("en_top_20"): continue
            if carril and a.get("carril_triage") != carril: continue
            if franja and contacto.get("franja_horaria") != franja: continue
            if canal and contacto.get("canal_sugerido") != canal: continue
            if alerta_invisible is not None and a.get("alerta_invisible_gps") != alerta_invisible: continue
        if q and q.lower() not in a["id_contrato"].lower() and q.lower() not in a["codigo_unidad"].lower():
            continue
        items.append({**a, "gestion_humana": GESTIONES_MEM.get(a["id_contrato"], {"estado": "pendiente"})})
    return {"schema_version": "1.5", "total": len(items), "items": items}

@app.get("/api/v1/contratos/{id_contrato}", dependencies=[Depends(require_auth)])
def detalle_contrato(id_contrato: str):
    item = next((a for a in ALERTAS if a["id_contrato"] == id_contrato), None)
    if not item:
        raise ApiError(404, "NOT_FOUND", f"Contrato {id_contrato} no encontrado")
    return {"schema_version": "1.5", **item, "gestion_humana": GESTIONES_MEM.get(id_contrato, {"estado": "pendiente"})}

@app.patch("/api/v1/contratos/{id_contrato}/gestion", dependencies=[Depends(require_auth)])
def registrar_gestion(id_contrato: str, payload: GestionPayload):
    if payload.estado not in ESTADOS_VALIDOS:
        raise ApiError(400, "INVALID_PARAMETER", f"estado debe ser uno de {sorted(ESTADOS_VALIDOS)}")
    if not any(a["id_contrato"] == id_contrato for a in ALERTAS):
        raise ApiError(404, "NOT_FOUND", f"Contrato {id_contrato} no encontrado")
    now = datetime.now(timezone.utc).isoformat()
    GESTIONES_MEM[id_contrato] = {
        "estado": payload.estado,
        "opcion_rescate": payload.opcion_rescate,
        "nota": payload.nota,
        "agente": payload.agente,
        "updated_at": now,
    }
    return {"schema_version": "1.5", "id_contrato": id_contrato, **GESTIONES_MEM[id_contrato]}
```

---

## 8. Comprobaciones de integración y seguridad (Smoke Tests)

```bash
# 1. Salud pública (sin datos sensibles)
curl -s http://localhost:8000/api/v1/health                                         # 200 OK

# 2. Verificación de candado obligatorio (sin token debe rechazar)
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8000/api/v1/alertas       # 401

# 3. Login y consumo autenticado
TOKEN=$(curl -s -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"'$DEMO_USER'","password":"'$DEMO_PASSWORD'"}' | jq -r .access_token)

curl -s -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/v1/resumen
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:8000/api/v1/alertas?solo_top20=true&franja=14:00-17:00"
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:8000/api/v1/alertas?solo_protegidos=true"
```