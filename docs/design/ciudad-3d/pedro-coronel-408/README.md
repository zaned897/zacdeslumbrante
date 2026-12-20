# Museo Pedro Coronel: boceto de la maqueta (#408)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el código: la
propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`). `medir.mjs` saca las cifras
(`medidas.json`) y `render.mjs` dibuja las láminas.

## Dónde está la portada y cómo se sabe
La portada está **al centro del lado sureste de la huella 7107** (fachada de 56.9 m, rumbo ~126°). Ese lado
da a la plazuela y a la Calle Plaza de Santo Domingo.
- **La plazuela de OpenStreetMap** (way 633807020, `place=square`, ODbL) toca ese lado del museo y el
  frente suroeste del templo: los dos edificios forman una escuadra alrededor de ella.
- **Foto:** [Museo Pedro Coronel - Fachada](https://commons.wikimedia.org/wiki/File:Museo_Pedro_Coronel_-_Fachada.JPG),
  ProtoplasmaKid, CC BY-SA 4.0. Muestra dos plantas con la portada al centro, y a la derecha asoma la torre
  de Santo Domingo. Con el templo a la derecha, quien mira está frente al lado sureste.
- **Segunda vista (lámina «plazuela»):** desde el sur de la plazuela salen el museo a la izquierda y el
  templo a la derecha (su maqueta actual, en gris), igual que en la foto.

Hay **una sola foto**. No encontré una segunda foto con licencia que muestre la entrada. Las fotos se
usan solo para proporciones, no como texturas.

## Separación del templo
**No hay separación:** las huellas 7107 y 8878 comparten un muro de 24.1 m (línea negra junto a la roja en
la planta). La propuesta no pisa el templo (0 m²); la maqueta actual sí, con 25.3 m².

## Qué cambia
- **La fachada se distingue:** dos plantas color crema con marcos de cantera, imposta, cornisa y portada
  barroca al centro con nicho, pináculos y frontón. Zócalo y escalinata en el extremo suroeste, que es el
  más bajo.
- **Sin patio:** ninguna vista lo confirma, así que la cubierta queda plana y no se modela patio.
- **Nada sale a la plazuela:** el paño va 2.4 m adentro de la huella. La primera versión de este PR sacaba
  40.7 m² de escalinata, cornisas y portada; ahora quedan 0.2 m².

## Láminas
Antes a la izquierda y después a la derecha, con la misma cámara y escala. El suelo es el relieve de
`centro-terreno` sin cambios, con y = 0 en la esquina más baja de la huella, como asienta la app. Al pie de
la fachada el suelo va de 0 a 1.3 m, y al fondo sube hasta 6.6 m. En las vistas de calle la cámara está a
5 o 6 m sobre el suelo donde se para.
![frente](antes-despues-frente.jpg)
![plazuela](antes-despues-plazuela.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

| | Actual | Propuesta |
|---|---|---|
| Bytes | 3,388 | 29,580 (objetivo ≤150 KB) |
| Triángulos | 32 | 654 (objetivo ≤3,000) |
| Fuera de la huella 7107 | 25.3 m² | 0.2 m² |
| Sobre el templo (8878) | 25.3 m² | 0 m² |

La planta se rasteriza a 10 cm, con 15 cm de tolerancia en el borde.

## App a 390 px (captura de la app, no lámina)
Es un build de producción local con la cámara compacta de la app (FOV 35°). El GLB y el encuadre se
sirvieron solo en el navegador de prueba; la cámara de la app no cambia.
![390](preview-390.jpg)

1. **Encuadre actual** (rumbo 135, tilt 58): las casas tapan el museo.
2. **La propuesta con el mismo encuadre:** tampoco se ve la fachada.
3. **Rumbo 306, tilt 40:** llega desde la plazuela y se ve la portada.

## Aproximado o sin confirmar (`PROTO:`)
- **Alturas a ojo:** planta baja 6.2 m, cornisa 12.2 m sobre el zócalo.
- **Vanos:** número y ancho, aproximados.
- **Portada:** frontón, nicho y pináculos, simplificados a partir de una sola foto.
- **Cubierta y patio:** cubierta plana supuesta; el patio queda sin modelar.
- **Fachadas laterales y trasera:** lisas.
- **Falta:**
  - una segunda foto de la entrada;
  - una vista aérea;
  - una foto de la fachada lateral.
