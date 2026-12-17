# Parroquia de Fátima: boceto de la maqueta (#412)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el código: la
propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`) y las láminas se regeneran
con `render.mjs` (el suelo de las láminas es el relieve real, solo leído).

## Hallazgo: una sola torre, no dos
La maqueta actual tiene dos torres con agujas oscuras. La foto muestra **una sola torre al centro de la
fachada**, de cantera rosa, con aguja del mismo color. Además, las dos torres actuales se salen de la
huella hacia la calle.

## Qué cambia (silueta primero, como pide la issue)
- **Torre central** que sobresale al poniente (la parte de 9 m de la huella): cuerpo alto, campanario con
  ventanas apuntadas, cuatro pináculos y una **aguja octogonal** delgada; cuatro agujas menores al pie.
  La punta queda a unos 46 m sobre el atrio.
- **Portada ojival con gablete** al pie de la torre, con dos pináculos y gradas; dos rosetones arriba.
- **Cuerpo de la fachada** a los lados de la torre (la parte de 22 m de la huella): pináculos en las
  esquinas, portadas laterales con gablete y una torrecilla con aguja al sur.
- **Nave** más baja hacia el oriente, con contrafuertes rematados en pináculos, ventanales y cubierta a dos
  aguas de cantera.
- El ornamento fino (tracerías, estatuas) no se modela: a 390 px solo se leería como ruido.

## Láminas (misma cámara y escala: antes a la izquierda, después a la derecha)
![frente](antes-despues-frente.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

**App a 390 px** con el encuadre actual (rumbo 135; build de producción local, la propuesta servida en lugar del GLB solo en el navegador de prueba):
![390](preview-390.jpg)

La silueta de una torre con aguja se lee bien en el móvil y ya no se confunde con una iglesia de dos
torres.

| | Actual | Propuesta |
|---|---|---|
| Bytes | 5,820 | 24,508 (tope 300 KB) |
| Triángulos | 90 | 550 (tope 20,000) |

## Fuentes (Wikimedia Commons, consultada el 2026-12-17; solo proporciones, no texturas)
- [Templo de Nuestra Señora de Fátima, Zacatecas, México 01](https://commons.wikimedia.org/wiki/File:Templo_de_Nuestra_Se%C3%B1ora_de_F%C3%A1tima,_Zacatecas,_M%C3%A9xico_01.jpg), Luisalvaz, CC BY-SA 4.0. Fachada con la torre central, portada, rosetones, pináculos y aguja.

## Aproximado o sin confirmar (`PROTO:`)
- **Cómo leí la huella:** la parte angosta del poniente es la torre, la ancha es el cuerpo de la fachada
  y la del oriente es la nave. La foto lo sugiere (la torre sobresale), pero no la vi desde arriba.
- Alturas a ojo, sin medición: atrio unos 5 m sobre la esquina más baja, cuerpo 12 m, nave 13 m, torre
  32 m y aguja hasta 46 m sobre el atrio.
- Los rosetones son cuadrados en la maqueta. Cubierta de la nave supuesta.
- Solo conté con una foto clara; Wikimedia limitó las descargas mientras trabajaba.
- **Falta:** una vista aérea o lateral (nave, cubierta y ábside) y una foto de la cabecera al oriente.
