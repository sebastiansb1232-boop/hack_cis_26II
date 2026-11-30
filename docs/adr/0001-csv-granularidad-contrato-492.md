# Granularidad del CSV de evaluación en 492 Contratos

Status: accepted

La documentación v1.5/v1.7 del proyecto describe un CSV entregable de 984 filas (una por Cuota del 2–15 de noviembre) con probabilidad `0.0` en las 14 Cuotas prepagadas, pero la plantilla oficial provista para la evaluación contiene exactamente 492 filas con columnas `codigo_cliente,fecha_corte,probabilidad` (una fila por Contrato). Decidimos mantener la granularidad del CSV en 492 Contratos para cumplir estrictamente la plantilla oficial: se fuerza `0.0` únicamente en los 2 Contratos con Prepago Total (`2/2` Cuotas prepagadas), mientras que los 10 Contratos con Prepago Parcial (`1/2` Cuota prepagada) conservan su probabilidad real evaluada para la semana 46 y se exponen diferenciados dentro del Escudo Anti-Fricción en el JSON de serving (sin afectar a Rol 1, que consume únicamente los JSON de 492 Contratos).
