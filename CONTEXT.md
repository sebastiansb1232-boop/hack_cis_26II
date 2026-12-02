# Cobranza Preventiva Millennium

Contexto de análisis predictivo y triage preventivo de cobranzas para contratos de leasing vehicular de Millennium, combinando historial de pagos y telemetría GPS.

## Language

### Entidades base

**Contrato**:
Acuerdo de leasing vehicular identificado por un código de cliente único (`CLIxxxxx`). Es la unidad de priorización y gestión operativa, y la unidad de predicción del Entregable 1.
_Avoid_: Usuario, cuenta, póliza

**Cuota**:
Vencimiento semanal de pago asociado a un Contrato, con fecha esperada, historial de pagos parciales y días de atraso. Es la unidad de predicción del Entregable 2 para Contratos elegibles al corte.
_Avoid_: Factura, recibo, pago

**Unidad**:
Vehículo físico asignado a un Contrato y monitoreado mediante un rastreador GPS identificado por un código de unidad.
_Avoid_: Auto, taxi, moto, dispositivo

**Gestor**:
Analista o agente de cobranzas de Millennium que utiliza la consola de triage para contactar conductores y verificar beneficios en el CRM interno.
_Avoid_: Usuario, operador, ejecutivo

### Protección de cartera

**Escudo Anti-Fricción**:
Capa de protección que aparta de la cobranza dura a los Contratos con Prepago Total, Prepago Parcial (semana cubierta) o Silencio GPS Técnico.
_Avoid_: Lista blanca, excluidos

**Prepago Total**:
Estado de un Contrato que ya completó por adelantado todas sus Cuotas correspondientes a la quincena de evaluación y queda bloqueado para cobranza.
_Avoid_: Al día, pagado

**Prepago Parcial**:
Estado de un Contrato que completó por adelantado solo la primera Cuota de la quincena de evaluación, quedando protegido para esa semana pero activo en evaluación para la semana siguiente.
_Avoid_: Prepago, exonerado

**Silencio GPS Técnico**:
Falla técnica o desconexión prolongada del rastreador en un Contrato que está al día en sus pagos y sin señales de manipulación; se deriva a soporte técnico y no a cobranza.
_Avoid_: Offline, sin señal

### Triage operativo

**Carril de Triage**:
Clasificación operativa que define el enfoque y tono de gestión para cada Contrato priorizado: Salud del Activo, Estrés de Flujo o Telemetría y Control.
_Avoid_: Categoría, segmento, cola

**Salud del Activo**:
Carril orientado a soporte preventivo ante fallas mecánicas, batería baja, parada prolongada o siniestro de la Unidad en un Contrato con pagos al día y sin bloqueo.
_Avoid_: Mantenimiento, taller

**Estrés de Flujo**:
Carril orientado a reestructuración temprana o recuperación formal ante pagos fragmentados, acuerdos fraccionados o atraso sostenido.
_Avoid_: Mora, cobranza dura

**Telemetría y Control**:
Carril de verificación técnica prioritaria o seguimiento de desbloqueo ante manipulación del rastreador, desconexión con atraso o Unidad bloqueada.
_Avoid_: Telemetría riesgo, fraude

**Arquetipo de Riesgo**:
Sub-clasificación operativa específica dentro de un Carril de Triage que describe la causa observable del riesgo de un Contrato y determina su guion y oferta de gestión.
_Avoid_: Perfil, etiqueta, subcategoría

**Resiliencia**:
Evaluación de la capacidad de permanencia de un Contrato según su antigüedad en cuotas y cumplimiento de acuerdos previos, condicionada a su Arquetipo de Riesgo para sugerir la oferta adecuada.
_Avoid_: Antigüedad, score de lealtad

**Guía de Servicios Millennium**:
Lista de palancas y servicios vigentes de Millennium o Lizzo sugeridos al Gestor para verificar elegibilidad en el CRM interno antes de contactar al conductor.
_Avoid_: Beneficios activos, integración CRM

### Evaluación predictiva

**Contrato en Mora al Corte**:
Contrato que a la fecha de corte mantiene al menos una Cuota con fecha esperada igual o anterior a siete días antes del corte sin completar, incluidas las Cuotas marcadas como Refinanciada. Queda excluido del universo del Entregable 2.
_Avoid_: Moroso crónico, atrasado, vencido

**Contrato Elegible**:
Contrato que no se encuentra en Mora al Corte y cuyas dos Cuotas de la quincena de evaluación integran el universo predictivo del Entregable 2.
_Avoid_: Al día, limpio, sano

**Nuevo Episodio**:
Atraso de 7 o más días ocurrido en la ventana de evaluación en un Contrato que al corte venía con menos de 7 días de atraso.
_Avoid_: Recaída, mora nueva, sorpresa

### Contacto preventivo

**Fricción Vial**:
Nivel de congestión o estrés de conducción estimado para una Unidad en una franja horaria comercial, combinando su telemetría histórica con los bloques de hora punta de Lima.
_Avoid_: Tráfico en vivo, ruta, mapa

**Ventana de Contacto Óptimo**:
Franja horaria histórica sugerida y canal de contacto (llamada preventiva o WhatsApp corto de 1 dígito) en que un Contrato presenta menor movimiento y baja Fricción Vial.
_Avoid_: Disponibilidad en vivo, horario de llamada

**Alerta Invisible GPS**:
Contrato al día en sus pagos al corte que presenta deterioro operativo en telemetría GPS (caída súbita de actividad, parada prolongada o evento de salud), anticipando riesgo antes del primer atraso.
_Avoid_: Falsa alarma, alerta silenciosa

**Pago Fragmentado**:
División de una misma Cuota en múltiples pagos parciales (`N° de pagos > 1`) o bajo acuerdo fraccionado, señal temprana de estrés de liquidez aun cuando la Unidad mantiene operación normal.
_Avoid_: Abono, cuota partida, pago chiquito

**Descalce de Cobro**:
Desfase entre los días de mayor actividad GPS de la Unidad (pico semanal de caja en fin de semana) y el día de vencimiento de su Cuota, elevando el riesgo cuando el cobro cae antes del pico.
_Avoid_: Mala fecha, desfase de calendario

**Gestión Humana**:
Registro operativo realizado por el Gestor sobre un Contrato priorizado (`pendiente`, `contactado`, `ticket_tecnico`, `reestructuracion`, `devolucion_voluntaria` o `descartado`) tras su contacto o verificación en CRM.
_Avoid_: Ticket cerrado, log de llamada
