# 001 · Feria de Guadalupe en «Hoy»: dos llamadas a `/events`

- **Estado:** en curso
- **Issue / PR:** #163 (decisión en su comentario del 6 dic)
- **Fecha:** 2026-12-06 · **Decide:** dueño

**Pregunta:** ¿cómo mostrar en «Hoy en Zacatecas» los eventos de un pueblo pegado a la capital, como la Feria de la Virgen de Guadalupe (`townId: "guadalupe"`), si `GET /api/py/events` sin `town` solo trae los de la capital y los de todo el estado?

**Qué probamos:** opción 1. La hoja pide `/events` y `/events?town=guadalupe`, junta los resultados y quita los repetidos por `id`. No cambia la API, `docs/API.md` ni el plan del agente.
Quedaron fuera:
- Opción 2: la API acepta varios pueblos (`town=zacatecas,guadalupe`). Cambia contrato y pruebas.
- Opción 3: Guadalupe cuenta como capital. Es una línea, pero el plan del agente propondría paradas a ~7 km del centro.

**Cómo sabremos si funciona:**
- La feria aparece en «Hoy» del 1 al 12 de diciembre, una sola vez y con «Fecha por confirmar».
- Si una de las dos llamadas falla, la hoja muestra lo que sí llegó.
- La hoja abre sin una espera notable frente a una sola llamada (anotar el tiempo de las dos en la preview).

**Cuándo cambiar a la opción 2:**
- Se suma un tercer pueblo a «Hoy» (habría tres llamadas o más).
- Las dos llamadas hacen notar la espera o duplican eventos que el `id` no alcanza a juntar.
- Otra pantalla (por ejemplo el plan del agente) también necesita los eventos de varios pueblos.

**Resultado:** primera medición en la preview del PR #388 (7 dic 2026):
- La feria aparece una sola vez en «Hoy», con «Fecha por confirmar»: la capital no trajo eventos ese día y `town=guadalupe` trajo `feria-virgen-guadalupe`.
- Tiempo: las dos llamadas en paralelo tardaron ~814 ms en total, lo mismo que cada una sola (814 y 813 ms). No suma espera.
- La hoja pide hoy, sábado y domingo, así que entre semana son 6 llamadas en paralelo, no 2.
- Con una llamada caída se muestra lo que llegó (prueba `todayAgenda.test.ts`).
- Hallazgo: «Agregar al paseo» de la feria no la suma, porque el paseo parte de la Plaza de Armas y el agente solo usa eventos del pueblo donde empieza. La hoja lo explica («es en Guadalupe…»). Si el dueño quiere que sí entre, eso apunta a la opción 2 o a decidir el punto de partida.

**Decisión:** pendiente.
