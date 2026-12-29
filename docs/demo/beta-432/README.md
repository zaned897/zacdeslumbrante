# Registro de la beta: recorrido en Android (#432)

En esta ronda pasan las 14 pruebas de la Ciudad, «Hoy» y el chat en un Android físico, con cinco observaciones para corregir. El visto bueno lo decide el dueño.

- **Candidato:** `main` en `34cec96`, publicado en https://zacdes-web.onrender.com durante las pruebas
- **Fecha:** 28 de diciembre de 2026
- **Probó:** Arturo (@arturojurardz-crypto)
- **Teléfono:** Samsung Galaxy A55 5G (SM-A556E), Android 17 (CP2A.260605.016), Chrome 159.0.8154.112
- **Alcance:** lo que ya está en `main`, como pidió el dueño en el issue el 28 de diciembre

> **`main` cambió después de las pruebas.** Las pruebas terminaron cerca de las 19:26 y entre las 19:38 y las 19:41 (hora de Zacatecas) entraron, entre otros, el chat breve (#456) y los adornos de Navidad (#450). Este registro no cubre esos cambios. Conviene repetir las pruebas del chat (9 a 13) y agregar los adornos.

«Reporte» quiere decir que Arturo lo probó y lo contó, sin captura.

## Android físico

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

## Emulación (no es teléfono físico)

Chromium con pantalla táctil simulada, sobre una copia local del mismo commit, sin la llave de Gemini.

| Ancho | Desborde horizontal | Errores de consola | Pantallas |
|---|---|---|---|
| 320 px | No | Ninguno | [Ver](emulacion-320.jpg) |
| 390 px | No | Ninguno | [Ver](emulacion-390.jpg) |

Se recorrieron la bienvenida, la ciudad, los filtros, la ficha, el asistente y la portada del chat. No se enviaron preguntas.

## Observaciones

Son de `34cec96`. El #456 cambió el largo de las respuestas, las fuentes y el formato del texto, así que puede haber resuelto los puntos 2, 3 y 4. No se ha comprobado en el teléfono.

1. **El chat se contradice con las fechas de la Catedral.** Dice que se construyó entre los siglos XVII y XVIII en [una respuesta](android-leyenda.jpg), y entre los siglos XVIII y XIX en [otra](android-horario-inicio.jpg).
2. **Un enlace sale mal formado.** El de turismo.zacatecas.gob.mx termina en [`/.*`](android-horario.jpg). `src/components/ChatMessageItem.tsx` toma el asterisco como parte de la dirección.
3. **Hay fuentes que no parecen del tema.** En la pregunta del horario salen «Trámites y Servicios Catastrales» y un título con texto de menú, «BoletinesMenú Acordeón INAH CompletoBanner 37 FILAH» ([captura](android-fuentes.jpg)).
4. **La respuesta útil tarda en llegar.** Una respuesta tardó unos 10 segundos en empezar, y las dos que se capturaron desde la ficha abren con la historia antes de contestar. Se relaciona con #429.
5. **El teclado corta el chat de la ficha.** El título y la X quedan cortados arriba, y el borde del campo de texto, abajo ([captura](android-teclado.jpg)).

## No entregado

- PlataBús (#425)
- Guía a pie (#427)
- Alternativa sin WebGL (#420)

## No verificado

- «Arma tu paseo» y compartir el paseo de tres paradas: esperan al #428.
- La hoja «Hoy en Zacatecas» con un evento: falta uno vigente con fuente.
- Adornos de Navidad: no estaban en `34cec96`; entraron después con el #450.
- Safari en iPhone.
- Red lenta y primera visita sin archivos guardados.
- LCP, INP y CLS: no se midieron, ni en campo ni en laboratorio.
- Errores de consola en el teléfono físico y en las respuestas del chat.
- Lector de pantalla y navegación con teclado.
- Comparación base/candidata: esta ronda revisa un solo candidato.
