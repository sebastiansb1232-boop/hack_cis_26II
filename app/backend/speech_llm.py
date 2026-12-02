"""Generador opcional de speech personalizado con LLM y guardrails de cumplimiento (Ley N.° 29733).

- Usa únicamente la biblioteca estándar (`urllib.request`) para mantener `requirements.txt` ligero.
- Nunca envía PII (`id_contrato`, `codigo_unidad`, coordenadas ni direcciones) a proveedores externos.
- Soporta Gemini (`GEMINI_API_KEY`) u OpenAI (`OPENAI_API_KEY`), con fallback determinístico seguro.
"""
from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from typing import Any

from app.backend.config import Settings

logger = logging.getLogger("gosti.speech_llm")

GUARDRAILS_APPLICADOS = [
    "Sin PII ni coordenadas enviadas al LLM",
    "Acotado a opciones de rescate aprobadas por Millennium",
    "Sin mención explícita de rastreo GPS ni score de riesgo",
]

SYSTEM_PROMPT = (
    "Eres un especialista senior en acompañamiento preventivo y cobranza empática de Millennium "
    "(alquiler-venta de vehículos en Perú). Redactas mensajes breves y respetuosos para conductores.\n"
    "REGLAS ESTRICTAS (NO NEGOCIABLES):\n"
    "1. Usa español natural de Perú, cercano y respetuoso (tuteo amable).\n"
    "2. NUNCA menciones 'GPS', 'telemetría', 'rastreo', 'modelo predictivo', 'score' ni porcentajes de riesgo.\n"
    "3. NUNCA inventes descuentos, condonaciones, prórrogas ni condiciones fuera de la opción de rescate indicada.\n"
    "4. Si el canal es WhatsApp, máximo 3–4 líneas con opciones numeradas cortas (1, 2, 3) para responder rápido "
    "y recuerda no responder mientras conduce.\n"
    "5. Si el canal es Llamada preventiva, redacta un guion de apertura breve (3–4 frases) preguntando primero "
    "si está estacionado y puede hablar.\n"
    "6. Devuelve ÚNICAMENTE el texto final del guion listo para copiar, sin comillas ni encabezados."
)


def _select_opcion(item: dict[str, Any], opcion_id: str | None) -> dict[str, Any]:
    opciones = item.get("opciones_rescate") or []
    if opcion_id:
        for op in opciones:
            if isinstance(op, dict) and str(op.get("id")) == str(opcion_id):
                return op
    if opciones and isinstance(opciones[0], dict):
        return opciones[0]
    return {
        "id": "GENERAL",
        "etiqueta": "Acompañamiento preventivo",
        "guion_whatsapp": (
            "Hola, te escribimos de Millennium para saber cómo va tu semana con la unidad y "
            "apoyarte con tu próxima cuota. Cuando estés estacionado, responde 1: Todo bien, "
            "2: Necesito revisar opciones de pago."
        ),
    }


def _build_anonymized_prompt(
    item: dict[str, Any],
    opcion: dict[str, Any],
    contexto_gestor: str,
    tono_objetivo: str | None,
) -> str:
    contacto = item.get("contacto_optimo") or {}
    motivos = item.get("motivos_negocio") or []
    motivos_txt = "; ".join(str(m) for m in motivos[:3]) if motivos else "Sin motivos adicionales"
    guia = item.get("guia_servicios_millennium") or {}
    palanca = str(guia.get("palanca_anti_ghosting") or "").strip()

    lines = [
        f"- Carril de gestión: {item.get('carril_triage') or 'ESTRES_FLUJO'}",
        f"- Situación / arquetipo: {item.get('arquetipo') or 'RIESGO_INCUMPLIMIENTO'}",
        f"- Nivel de severidad: {item.get('nivel_severidad') or 'AMBAR'}",
        f"- Canal recomendado: {contacto.get('canal_sugerido') or 'WHATSAPP_CORTO'}",
        f"- Franja histórica sugerida: {contacto.get('franja_horaria') or 'Sin franja definida'}",
        f"- Día habitual de pago: {contacto.get('dia_habitual_pago') or 'Sin patrón claro'}",
        f"- Tono solicitado: {tono_objetivo or item.get('tono_gestion') or 'Empático y preventivo'}",
        f"- Factores de riesgo internos (NO mencionar al cliente como score/GPS): {motivos_txt}",
        f"- Opción de rescate aprobada: {opcion.get('etiqueta') or 'Acompañamiento preventivo'}",
        f"- Guion base de referencia: {opcion.get('guion_whatsapp') or ''}",
    ]
    if palanca:
        lines.append(f"- Palanca sugerida: {palanca}")
    if contexto_gestor:
        lines.append(f"- Contexto adicional ingresado por el gestor: {contexto_gestor}")

    lines.append(
        "\nRedacta ahora una versión personalizada del guion adaptada a este contexto específico."
    )
    return "\n".join(lines)


def _call_gemini(api_key: str, model: str, user_prompt: str) -> str:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.4,
            "maxOutputTokens": 320,
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "x-goog-api-key": api_key,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    candidates = data.get("candidates") or []
    parts = ((candidates[0].get("content") or {}).get("parts") or []) if candidates else []
    text = "".join(str(p.get("text") or "") for p in parts).strip()
    if not text:
        raise ValueError("Gemini devolvió una respuesta vacía")
    return text


def _call_deepseek(api_key: str, model: str, user_prompt: str) -> str:
    url = "https://api.deepseek.com/chat/completions"
    payload = {
        "model": model,
        "temperature": 0.4,
        "max_tokens": 300,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    choices = data.get("choices") or []
    text = str(((choices[0].get("message") or {}).get("content")) or "").strip() if choices else ""
    if not text:
        raise ValueError("DeepSeek devolvió una respuesta vacía")
    return text


def _call_openai(api_key: str, model: str, user_prompt: str) -> str:
    url = "https://api.openai.com/v1/chat/completions"
    payload = {
        "model": model,
        "temperature": 0.4,
        "max_tokens": 300,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    choices = data.get("choices") or []
    text = str(((choices[0].get("message") or {}).get("content")) or "").strip() if choices else ""
    if not text:
        raise ValueError("OpenAI devolvió una respuesta vacía")
    return text


def _build_contextual_fallback(
    item: dict[str, Any],
    opcion: dict[str, Any],
    contexto_gestor: str,
    tono_objetivo: str | None,
) -> str:
    contacto = item.get("contacto_optimo") or {}
    canal = str(contacto.get("canal_sugerido") or "")
    dia_pago = str(contacto.get("dia_habitual_pago") or "").strip()
    base_script = str(opcion.get("guion_whatsapp") or "").strip()
    carril = str(item.get("carril_triage") or "")

    saludo = (
        "Hola, te saluda el equipo de acompañamiento de Millennium. "
        if canal == "LLAMADA_PREVENTIVA"
        else "Hola, te escribimos de Millennium (responde solo cuando estés estacionado). "
    )

    if canal == "LLAMADA_PREVENTIVA":
        apertura = "¿Estás estacionado y tienes un minuto para conversar? "
    else:
        apertura = ""

    if contexto_gestor:
        nota_ctx = f"Tomamos en cuenta lo que nos comentas ({contexto_gestor.rstrip('.')}). "
    elif carril == "SALUD_ACTIVO":
        nota_ctx = "Queremos confirmar que tanto tú como tu unidad se encuentren operando sin inconvenientes esta semana. "
    elif carril == "TELEMETRIA_CONTROL":
        nota_ctx = "Queremos validar contigo el estado de tu unidad y coordinar cualquier revisión técnica si hace falta. "
    elif dia_pago:
        nota_ctx = f"Como sabemos que sueles organizar tu cuota los días {dia_pago}, queremos coordinar contigo con anticipación. "
    else:
        nota_ctx = ""

    cierre_tono = ""
    if tono_objetivo and "directo" in tono_objetivo.lower():
        cierre_tono = " Confírmanos hoy la opción que mejor se ajuste para dejarlo registrado."
    elif tono_objetivo and "emp" in tono_objetivo.lower():
        cierre_tono = " Cuenta con nosotros para buscar la alternativa más cómoda sin afectar tu operación."

    if base_script:
        # Evitar doble "Hola," si el guion base ya inicia con saludo
        cuerpo = base_script[5:].lstrip(", ") if base_script.lower().startswith("hola") else base_script
        return f"{saludo}{apertura}{nota_ctx}{cuerpo}{cierre_tono}".strip()

    return (
        f"{saludo}{apertura}{nota_ctx}"
        "Responde 1: Todo bien con mi cuota, 2: Necesito revisar opciones de apoyo, 3: Requiero soporte operativo."
        f"{cierre_tono}"
    ).strip()


def generate_personalized_speech(
    item: dict[str, Any],
    cfg: Settings,
    *,
    opcion_id: str | None = None,
    contexto_gestor: str = "",
    tono_objetivo: str | None = None,
) -> dict[str, Any]:
    """Genera un speech personalizado usando LLM (si hay API key) o fallback contextual seguro."""
    clean_ctx = contexto_gestor.strip()[:300]
    clean_tono = tono_objetivo.strip()[:60] if tono_objetivo else None

    if item.get("protegido"):
        motivo = str(item.get("motivo_proteccion") or "Escudo Anti-Fricción")
        return {
            "speech": (
                f"Contrato protegido por Escudo Anti-Fricción ({motivo}). "
                "No enviar mensajes de cobranza; limitar cualquier contacto únicamente a soporte técnico si aplica."
            ),
            "origen": "reglas_contextuales",
            "modelo": "escudo-antifriccion",
            "guardrails_aplicados": GUARDRAILS_APPLICADOS,
        }

    opcion = _select_opcion(item, opcion_id)
    user_prompt = _build_anonymized_prompt(item, opcion, clean_ctx, clean_tono)

    if cfg.deepseek_api_key:
        try:
            text = _call_deepseek(cfg.deepseek_api_key, cfg.deepseek_model, user_prompt)
            return {
                "speech": text,
                "origen": "deepseek",
                "modelo": cfg.deepseek_model,
                "guardrails_aplicados": GUARDRAILS_APPLICADOS,
            }
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError, json.JSONDecodeError) as exc:
            logger.warning("Fallo temporal llamando a DeepSeek (%s); probando respaldo", exc)

    if cfg.gemini_api_key:
        try:
            text = _call_gemini(cfg.gemini_api_key, cfg.gemini_model, user_prompt)
            return {
                "speech": text,
                "origen": "gemini",
                "modelo": cfg.gemini_model,
                "guardrails_aplicados": GUARDRAILS_APPLICADOS,
            }
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError, json.JSONDecodeError) as exc:
            logger.warning("Fallo temporal llamando a Gemini (%s); usando fallback contextual", exc)

    if cfg.openai_api_key:
        try:
            text = _call_openai(cfg.openai_api_key, cfg.openai_model, user_prompt)
            return {
                "speech": text,
                "origen": "openai",
                "modelo": cfg.openai_model,
                "guardrails_aplicados": GUARDRAILS_APPLICADOS,
            }
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError, json.JSONDecodeError) as exc:
            logger.warning("Fallo temporal llamando a OpenAI (%s); usando fallback contextual", exc)

    fallback = _build_contextual_fallback(item, opcion, clean_ctx, clean_tono)
    return {
        "speech": fallback,
        "origen": "reglas_contextuales",
        "modelo": "plantilla-adaptativa-v1",
        "guardrails_aplicados": GUARDRAILS_APPLICADOS,
    }
