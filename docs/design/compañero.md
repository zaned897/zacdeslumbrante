# El compañero: cuándo habla, qué ofrece y cuándo se calla

> Nivel: **boceto** (#156, propuesta M). Diseño: sección `#propuesta-m` del adelanto. Nada aquí es código.

La mascota y el avatar son **un solo compañero**: la cara del agente turístico (#65, #152). No es otro canal de avisos. Habla poco, siempre con un motivo y siempre con una forma de cerrarlo.

## Punto de partida (ya en la app)

Esto no se rediseña. La propuesta M lo toma tal cual y solo dice cuándo lo abre el compañero.

- **Tarjeta de la mascota** en la ciudad 3D y la hoja «Sacar a pasear» (propuesta F, #112).
- **«Arma tu paseo» y «Tu paseo»** (#167; costuras cerradas en #279): chips de tiempo, intereses, presupuesto, movilidad y «tengo hambre», y paradas con hora de llegada, caminata, espera, motivo y «Otra opción». También «Ver en la ciudad», «Empezar» y «Compartir».
- **Ruta numerada** en la ciudad 3D (#168).
- **Aviso de algo cerca durante el paseo:** lo diseña la propuesta S (#157, PR #378): globo sobre la mascota con «Agregar al paseo», «Preguntar» y «Descartar». M no lo duplica; solo lo cuenta dentro de los límites de abajo.

Lo nuevo de M es **«Hoy en Zacatecas»** y las reglas comunes de todos los momentos.

## Momentos

| Momento | Qué dice | Acciones | Fuente de datos | Se cierra con |
|---|---|---|---|---|
| **Al abrir** (una vez al día) | Una línea en la tarjeta de la mascota, solo si hay algo publicado hoy: «Hoy hay Feria de la Virgen de Guadalupe». Si no hay nada, su frase de ánimo de siempre. | Tocar la línea abre «Hoy en Zacatecas». | `GET /events` | No hace falta: la línea vuelve a la frase de ánimo al día siguiente o después de abrirla. |
| **Al armar el plan** | Nada nuevo: «Arma tu paseo» ya pregunta. Si un evento de hoy tiene `placeId` y cabe, el plan lo puede proponer como parada, con su motivo. | Las de «Tu paseo». | `POST /agent/plan` (#164) | «Otra opción» o ✕ de la hoja. |
| **Cerca de una oportunidad** | Propuesta S (#157). | Agregar al paseo · Preguntar · Descartar | `GET /nearby` | Descartar, o alejarse más de 250 m. |
| **Al cambiar el plan** | Una línea en «Tu paseo», no un globo: «Cambié la parada 2: la espera ya no cabía». | Deshacer. | `notes` de `/agent/plan` | Deshacer o seguir. |
| **Al terminar** | Celebra en la tarjeta de la mascota: cuántas paradas y el ánimo que sube. | «Compartir» y «Otro paseo». | Lo que ya guarda el dispositivo | ✕ |

## Límites

- **Un aviso a la vez.** Si hay un globo abierto, el siguiente espera.
- **Un aviso de oportunidad cada 5 minutos como mucho** (la cifra de S). «Al abrir» cuenta una vez al día y no gasta ese turno.
- **Nunca** durante el recorrido de la cabina (#363), con el chat abierto, sobre una hoja abierta («Arma tu paseo», «Tu paseo», «Hoy») ni con movimiento reducido en animación.
- **Descartar es para siempre en ese paseo**, con «Deshacer» unos segundos.
- **No duplica controles.** El compañero no tiene su propio botón de «Arma tu paseo», «Compartir» o «Ver en el mapa»: abre la hoja que ya los tiene.
- Las señales siguen `señales-del-agente.md`: mucha gente es espera, no calidad.

## «Hoy en Zacatecas»

- **Dónde:** un chip **Hoy** al inicio de la fila de chips de la ciudad 3D (antes de Comer, Museos…), con el número de eventos. Sin eventos publicados, el chip no aparece. La línea de la mascota al abrir lleva al mismo lugar.
- **La hoja:** tarjetas de hoy y del fin de semana, agrupadas por evento (no se repite la misma feria en cada día). Cada tarjeta muestra:
  - nombre y fechas (`start`–`end`) y pueblo (`townId`);
  - fuente: `sourceNote` enlazada a `sourceUrl`, y «Revisado AAAA-MM-DD» (`reviewedAt`);
  - con `provisional: true`, la etiqueta **«Fecha por confirmar»**;
  - «Ver en el mapa» solo si trae `placeId`; «Agregar al paseo» pide el plan con ese lugar (#167). Sin `placeId`, solo la fuente.
- **Estado vacío:** «Hoy no hay eventos registrados», con un enlace a las fiestas del año de la fuente oficial. Sin API, ni el chip ni la hoja aparecen.
- **Nunca se muestran** eventos `status: "pending"`, que es como llegan los automáticos (#162): `GET /events` ya solo devuelve los publicados.
- **Propuesta para la API** (no existe aún): la capital y su zona conurbada. Hoy, `GET /events` sin `town` no trae la Feria de la Virgen de Guadalupe (`townId: "guadalupe"`), aunque Guadalupe está pegada a la capital. La cinta pediría también `town=guadalupe`, o la API aceptaría varios pueblos. Lo decide el dueño.

## Fuera de alcance

Código en `src/`, mascota 3D animada (#218), misiones y tesoros (#219–#225), cuentas (el plan vive en el dispositivo y en la liga, #169).
