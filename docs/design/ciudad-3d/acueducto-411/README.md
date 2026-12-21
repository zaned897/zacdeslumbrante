# Acueducto El Cubo: boceto de la maqueta (#411)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el código: la
propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`), las cifras salen de
`medir.mjs` (`medidas.json`) y las láminas se regeneran con `render.mjs`. Todo lee el relieve de
`public/data/centro-terreno` sin modificarlo.

```
node docs/design/ciudad-3d/acueducto-411/propuesta.mjs
node docs/design/ciudad-3d/acueducto-411/medir.mjs
node docs/design/ciudad-3d/acueducto-411/render.mjs
```

## Qué tramo se propone (revisión del PR #438)
- **Trazo de referencia:** el eje del acueducto en OpenStreetMap (way 1192148339, `bridge=aqueduct`),
  de 266 m. En `trazo.mjs` va en metros locales, junto con las calles que lo cruzan.
- **Tramo propuesto:** de s = 66 a s = 174 m sobre ese eje (107 m). El extremo sur queda a 7 m del eje
  del Callejón del Triunfo y el extremo norte a 7 m de la calzada sur de la Av. González Ortega. Corre
  por el borde poniente de la antigua plaza de toros (huella 6661, hoy hotel). El tramo se eligió
  porque las dos calles lo delimitan en el mapa y ninguna calle lo cruza.
- **Lo que no se modela:** los 159 m restantes del trazo de OSM. Al norte, el trazo cruza las dos
  calzadas de González Ortega y un andador; al sur, el Callejón del Triunfo y la Av. Ignacio Rayón.
  No sé cómo salva el acueducto real esas calles, así que no se inventa.
- **La maqueta actual** (110 m con el rumbo del registro) cubre s = 91 a 198. Su extremo norte pone
  apoyos sobre las dos calzadas de González Ortega: 5.8 y 5.7 m² de apoyo dentro del arroyo, medidos
  con un corte a 1 m sobre el terreno. La propuesta no tiene apoyos en ninguna calle.

## Qué cambia en la forma
- **Arcos de medio punto.** La maqueta actual tiene vanos rectos bajo un canal grueso. La propuesta
  dibuja cada arco redondo (10 dovelas), con una rosca clara en las dos caras.
- **Ritmo:** 18 arcos de 3.8 m de luz con apoyos de 2 m, es decir 5.8 m de eje a eje. La maqueta
  actual tiene 15 vanos cada 7 m.
- **Remate plano y delgado** sobre el canal.
- **Apoyos sobre la pendiente:** en el tramo, el terreno baja unos 6 m de sur a norte. El canal va
  a nivel y cada apoyo nace de un zócalo que asoma 0.5 m sobre el suelo en su sitio y se hunde 2 m.
  Por eso los arcos crecen hacia el norte: la cornisa queda a 4.4 m del suelo en el extremo sur y a
  10.5 m en el norte. El alzado con corte del terreno y su detalle norte lo muestran. En la maqueta
  actual los apoyos son iguales y se hunden en el relieve del sur.

### ¿De qué imagen salen los arcos?
**No se contaron en una imagen.** No encontré una vista que muestre el tramo completo. El número
sale de dividir el largo del tramo (107 m, medido en OSM) entre el paso de 5.8 m. Ese paso se estimó
en la foto «Acueducto Zacatecas 1» (Ramiparr), donde el claro de cada arco mide unas dos veces el
ancho del apoyo. Es una cifra aproximada (`PROTO:`), no un conteo.

## Láminas (misma cámara y escala: antes a la izquierda, después a la derecha)
**Planta** con el eje completo de OSM (azul punteado), la cota del tramo propuesto y sus dos extremos
(terracota), las calles que cruza y las cifras de `medidas.json`:
![planta](antes-despues-planta.jpg)

**Alzado longitudinal** desde el poniente, sin perspectiva, con el corte del terreno por el eje de
OSM. Las barras oscuras son el arroyo de cada calle:
![longitudinal](antes-despues-longitudinal.jpg)

**Detalle del extremo norte:** a la izquierda, la maqueta actual con apoyos en las dos calzadas; a la
derecha, la propuesta termina antes de la avenida:
![alzado norte](antes-despues-alzado-norte.jpg)

![oblicua](antes-despues-oblicua.jpg)

**App a 390 px** con el encuadre actual de la tarjeta compacta (build de producción local; la
propuesta se sirve en lugar del GLB solo en el navegador de prueba). Detrás de los árboles se leen
los arcos redondos. Para este lugar, cambiar `focus` en el registro no movió la cámara en mi prueba,
así que no propongo otro rumbo:
![390](preview-390.jpg)

| | Actual | Propuesta |
|---|---|---|
| Bytes | 27,516 | 101,952 (meta de #422: 150 KB) |
| Triángulos | 620 | 2,390 (meta de #422: 3,000) |
| Tramo sobre el eje de OSM | s = 91 a 198 m | s = 66 a 174 m |
| Apoyos en el arroyo de las calles | 11.5 m² (G. Ortega) | 0 m² |
| Sobre la huella de la plaza de toros | 0 m² | 0 m² |

## Fuentes
- OpenStreetMap: eje del acueducto (way 1192148339) y calles que lo cruzan (ways 1065753829,
  1065753830, 292823168, 1065753831, 1065753832, 1018685378, 29132459, 1065719907, 1065719906,
  29132470, 1065719905, 1065719904). © colaboradores de OpenStreetMap, ODbL 1.0, consultado el
  2026-12-20.
- Wikimedia Commons, consultadas el 2026-12-17. Solo se tomaron proporciones, no texturas:
  - [Acueducto Lateral](https://commons.wikimedia.org/wiki/File:Acueducto_Lateral.JPG), A01400614,
    CC BY-SA 3.0. Apoyos altos de mampostería y arcos de medio punto, vista a lo largo.
  - [Acueducto Zacatecas 1](https://commons.wikimedia.org/wiki/File:Acueducto_Zacatecas_1.JPG),
    Ramiparr, CC BY-SA 3.0. Ritmo de arcos, roscas claras y remate plano; de aquí sale el paso.
  - [Quinta Real, acueducto](https://commons.wikimedia.org/wiki/File:Quinta_Real,_acueducto_-_panoramio.jpg),
    JavierDo, CC BY-SA 3.0. La arquería junto a la antigua plaza de toros.

## Aproximado o sin confirmar (`PROTO:`)
- **Número de arcos:** derivado del largo y de un paso estimado, no contado (ver arriba).
- Luz, ancho de apoyo y altura de la imposta (7 m sobre el punto del registro) se tomaron a ojo de
  fotos con árboles y coches como escala. No hallé medidas publicadas.
- **Ancho de las calles:** OSM da solo el eje. Supuse 3.5 m de medio ancho por calzada en las
  avenidas y 3 m en el callejón. Con esos anchos, el extremo de la propuesta queda a unos 3.5 m del
  borde del arroyo.
- **Canal a nivel:** es una simplificación. Un acueducto baja poco a poco hacia la ciudad, pero no
  sé cuánto en este tramo.
- **Zócalos de los apoyos:** supuestos. En una foto se ve una base de piedra más ancha al pie.
- **Desfase con el registro:** la propuesta sigue el eje de OSM. Su centro queda unos 25 m al sur del
  punto del registro, que no se cambia; la app la asienta a la altura del terreno en ese punto.
- **Falta:** una vista aérea o lateral completa del tramo para contar los arcos, y una medida de la
  altura de un arco.
