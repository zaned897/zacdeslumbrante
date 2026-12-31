# Registro de la beta: recorrido en Android (#432)

Pasan las 14 pruebas de la Ciudad, «Hoy» y el chat en un Android físico sobre `34cec96`. Una segunda revisión breve sobre `9bf9c7c` encontró que el chat da para la Catedral un horario distinto al de la ficha. El visto bueno lo decide el dueño.

- **Candidato:** `main` en `34cec96`, publicado en https://zacdes-web.onrender.com durante las pruebas
- **Fecha:** 28 de diciembre de 2026
- **Probó:** Arturo (@arturojurardz-crypto)
- **Teléfono:** Samsung Galaxy A55 5G (SM-A556E), Android 17 (CP2A.260605.016), Chrome 159.0.8154.112
- **Alcance:** lo que ya está en `main`, como pidió el dueño en el issue el 28 de diciembre

> **`main` cambió después de las pruebas.** Las pruebas terminaron cerca de las 19:26 y entre las 19:38 y las 19:41 (hora de Zacatecas) entraron, entre otros, el chat breve (#456) y los adornos de Navidad (#450). La [segunda revisión](#segunda-revisión-9bf9c7c) cubre solo tres puntos de esa versión; las demás pruebas no se repitieron.

«Reporte» quiere decir que Arturo lo probó y lo contó, sin captura.

## Android físico (`34cec96`)

| Prueba | Resultado | Evidencia | Qué pasó |
|---|---|---|---|
| 1. Bienvenida | Pasa | Video, 0:00 a 0:05 | Salen las tres pantallas, la ayuda de gestos y la ciudad |
| 2. Moverse por la ciudad | Pasa | [Cuadro del video](android-ciudad.jpg) y reporte | Fluido; girar resultó un poco molesto hasta acostumbrarse |
| 3. Tocar la Catedral | Pasa | [Cuadro del video](android-catedral.jpg) | Se acerca y abre la tarjeta correcta |
| 4. Leer la ficha | Pasa | [Cuadro del video](android-ficha.jpg) | Foto, horario, costo y botón del asistente |
| 5. Salir de la ficha | Pasa | Reporte | Cierra con la X |
| 6. Filtro «Templos» | Pasa | Reporte | |
| 7. «Hoy» con fecha vencida | Pasa | Video | El botón «Hoy» no sale: ningún evento vigente tiene fuente. La Feria de la Virgen de Guadalupe, que terminó el 12 de diciembre, no aparece |
| 8. Aviso «Posadas y Navidad» | Pasa | Reporte | |
| 9. Preguntar desde la ficha | Pasa | [Inicio](android-horario-inicio.jpg) y [horario](android-horario.jpg) | De 07:00 a 20:00 o 20:30 y entrada gratuita; la ficha dice 20:30 |
| 10. Abrir una fuente | Pasa | Reporte y [lista de fuentes](android-fuentes.jpg) | No quedó anotado cuál se abrió |
| 11. Chat general | Pasa | Reporte | |
| 12. Pedir un paseo por chat | Pasa | [Captura](android-paseo.jpg) | No muestra código; manda a Planes → Arma tu paseo (#430). Se probó en el chat de la ficha |
| 13. Teclado abierto | Pasa | [Captura](android-teclado.jpg) | Se ven el texto y el botón de enviar |
| 14. Datos móviles | Pasa | Reporte | La ciudad se vio en unos 2 segundos, medidos a ojo. La página ya se había abierto en ese teléfono, así que pudo usar archivos guardados. No equivale a una red lenta ni a una primera visita |

## Segunda revisión (`9bf9c7c`)

Mismo teléfono, a las 20:14 y 20:15 del 28 de diciembre, con la versión que trae el #450 y el #456.

| Prueba | Resultado | Evidencia | Qué pasó |
|---|---|---|---|
| Adornos de Navidad | Pasa | [Captura](ronda2-navidad.jpg) | La ciudad se ve de noche, con luces en las calles y nieve. Falta comprobar que se retiren después del 6 de enero |
| Horario desde la ficha | Falla | [Captura](ronda2-horario.jpg) | Contesta corto y primero lo que se preguntó, pero dice que el horario no está disponible y luego da 7:00 a 21:00 «sin confirmar». La ficha dice 07:00 a 20:30 |
| Teclado abierto | Pasa, con detalle | [Captura](ronda2-teclado.jpg) | Se ven el texto y el botón de enviar; el título y la X siguen cortados |

## Emulación (no es teléfono físico)

Chromium con pantalla táctil simulada, sobre una copia local del mismo commit, sin la llave de Gemini.

| Ancho | Desborde horizontal | Errores de consola | Pantallas |
|---|---|---|---|
| 320 px | No | Ninguno | [Ver](emulacion-320.jpg) |
| 390 px | No | Ninguno | [Ver](emulacion-390.jpg) |

Se recorrieron la bienvenida, la ciudad, los filtros, la ficha, el asistente y la portada del chat. No se enviaron preguntas.

## Observaciones

Cada punto dice cómo quedó en la segunda revisión.

1. **El chat se contradice con las fechas de la Catedral.** Dice que se construyó entre los siglos XVII y XVIII en [una respuesta](android-leyenda.jpg), y entre los siglos XVIII y XIX en [otra](android-horario-inicio.jpg). No se volvió a probar.
2. **Un enlace sale mal formado.** El de turismo.zacatecas.gob.mx termina en [`/.*`](android-horario.jpg). `src/components/ChatMessageItem.tsx` toma el asterisco como parte de la dirección. En la segunda revisión el enlace, a otro sitio, salió bien.
3. **Hay fuentes que no parecen del tema.** En la pregunta del horario salen «Trámites y Servicios Catastrales» y un título con texto de menú, «BoletinesMenú Acordeón INAH CompletoBanner 37 FILAH» ([captura](android-fuentes.jpg)). En la segunda revisión no se alcanzan a ver las fuentes.
4. **La respuesta útil tarda en llegar.** Una respuesta tardó unos 10 segundos en empezar, y las dos que se capturaron desde la ficha abren con la historia antes de contestar. Se relaciona con #429. En la segunda revisión la respuesta ya es corta y va al punto; no se midió cuánto tardó.
5. **El teclado corta el chat de la ficha.** El título y la X quedan cortados arriba, y el borde del campo de texto, abajo ([captura](android-teclado.jpg)). Sigue igual en la [segunda revisión](ronda2-teclado.jpg).
6. **El chat y la ficha dan horarios distintos (segunda revisión).** La ficha de la Catedral dice hasta las 20:30 y el chat, hasta las 21:00 ([captura](ronda2-horario.jpg)). El dato de la ficha está en `src/data/places.ts`; falta confirmar cuál es el correcto.
7. **Sale un título interno (segunda revisión).** El visitante lee «Protocolo de Declaración de Brecha de Datos» ([captura](ronda2-horario.jpg)). El texto es `dataGapTitle`, en `src/data/i18n.ts`.

## No entregado

- PlataBús (#425)
- Guía a pie (#427)
- Alternativa sin WebGL (#420)

## No verificado

- «Arma tu paseo» y compartir el paseo de tres paradas: esperan al #428.
- La hoja «Hoy en Zacatecas» con un evento: falta uno vigente con fuente.
- Retiro de los adornos de Navidad después del 6 de enero.
- En `9bf9c7c`: todo lo que no aparece en la segunda revisión.
- Safari en iPhone.
- Red lenta y primera visita sin archivos guardados.
- LCP, INP y CLS: no se midieron, ni en campo ni en laboratorio.
- Errores de consola en el teléfono físico y en las respuestas del chat.
- Lector de pantalla y navegación con teclado.
- Comparación completa entre `34cec96` y `9bf9c7c`.
