# Acueducto El Cubo: boceto de la maqueta (#411)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el código: la
propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`) y las láminas se regeneran
con `render.mjs`. Las dos leen el relieve de `public/data/centro-terreno` sin modificarlo.

## Qué cambia
- **Arcos de medio punto de verdad.** La maqueta actual tiene vanos rectos con tres escalones bajo un
  canal grueso. La propuesta dibuja cada arco redondo (10 dovelas) con una rosca clara en las dos caras,
  que es lo que más se reconoce en las fotos.
- **Ritmo más cerrado:** 18 arcos de 3.8 m de luz con apoyos de 2 m (5.8 m de eje a eje), en vez de
  15 vanos de 4.8 m cada 7 m. En las fotos el claro mide unas dos veces el ancho del apoyo.
- **Remate plano y delgado** sobre el canal, sin el bloque grueso actual.
- **Cómo rematan los apoyos sobre el relieve:** el terreno baja unos 5 m de sur a norte en el tramo.
  El canal va a nivel y cada apoyo nace de un zócalo que asoma 0.5 m sobre el suelo en su sitio, así que
  los arcos crecen hacia el norte: la cornisa queda a unos 5.3 m del suelo en el extremo sur y a 10.1 m
  en el norte. En la maqueta actual los apoyos son iguales y se hunden en el relieve del sur.
- Mismo tramo, posición y rumbo que la maqueta actual.

## Láminas (misma cámara y escala: antes a la izquierda, después a la derecha)
**Alzado longitudinal** desde el poniente, sin perspectiva, con el corte del terreno por el eje:
![longitudinal](antes-despues-longitudinal.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

**App a 390 px** con el encuadre actual (rumbo 100; build de producción local, la propuesta servida en lugar del GLB solo en el navegador de prueba):
![390](preview-390.jpg)

Detrás de los árboles ya se leen los arcos redondos y las roscas claras.

| | Actual | Propuesta |
|---|---|---|
| Bytes | 27,516 | 101,952 (tope 300 KB) |
| Triángulos | 620 | 2,390 (tope 20,000) |

## Fuentes (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas)
- [Acueducto Lateral](https://commons.wikimedia.org/wiki/File:Acueducto_Lateral.JPG), A01400614, CC BY-SA 3.0. Apoyos altos de mampostería y arcos de medio punto, vista a lo largo.
- [Acueducto Zacatecas 1](https://commons.wikimedia.org/wiki/File:Acueducto_Zacatecas_1.JPG), Ramiparr, CC BY-SA 3.0. Ritmo de arcos, roscas claras y remate plano.
- [Quinta Real, acueducto](https://commons.wikimedia.org/wiki/File:Quinta_Real,_acueducto_-_panoramio.jpg), JavierDo, CC BY-SA 3.0. La arquería junto a la antigua plaza de toros.

## Aproximado o sin confirmar (`PROTO:`)
- Luz, ancho de apoyo y altura de la imposta (7 m sobre el punto del registro), a ojo desde fotos con
  árboles y coches como escala. No hallé medidas publicadas.
- El canal a nivel es una simplificación: un acueducto baja poco a poco hacia la ciudad, pero no sé
  cuánto en este tramo.
- El largo (110 m) y los extremos son los de la maqueta actual. En la planta el extremo norte cruza
  dos calles del trazo; falta confirmar dónde termina la arquería.
- Zócalos de los apoyos supuestos; en una foto se ve una base de piedra más ancha al pie.
- **Falta:** una vista aérea o lateral completa del tramo, y una medida de la altura de un arco.
