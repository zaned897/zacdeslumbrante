# Palacio de Gobierno: boceto de la maqueta (#405)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el encuadre (#396):
la propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`). `medir.mjs` saca las cifras
(`medidas.json`) y `render.mjs` dibuja las láminas.

## Qué frente da a la Plaza de Armas
**El poniente** (lado de 41.2 m de la huella 8714, mira al rumbo ~283°). Es el único lado de la huella
que da a un espacio abierto: el norte y el sur colindan con otras huellas (líneas grises en la planta) y el
oriente da a una calle angosta. La Catedral queda al suroeste, al otro lado de la plaza.

**Corrección de esta revisión:** la primera versión del PR ponía la fachada en el lado norte, que es
medianero. Ahora la fachada, la portada y la espadaña (el remate con campana) están en el lado poniente,
hacia la plaza.

Fotos (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas):
- [Fachada Principal del Palacio de Gobierno del estado de Zacatecas](https://commons.wikimedia.org/wiki/File:Fachada_Principal_del_Palacio_de_Gobierno_del_estado_de_Zacatecas.jpg),
  Juan Ma Lugo, 2013, CC BY-SA 3.0. Frente completo: siete calles, portada central y espadaña en el eje.
- [Palacio de Gobierno del estado de Zacatecas,](https://commons.wikimedia.org/wiki/File:Palacio_de_Gobierno_del_estado_de_Zacatecas,.jpg),
  Juan Ma Lugo, 2013, CC BY-SA 3.0. Panorámica desde la plaza, con la Catedral a la derecha. Eso concuerda
  con mirar al oriente desde la plaza, con la Catedral al sur.

Las dos fotos son del mismo autor. El lado se decidió por las huellas, y la panorámica lo confirma. No pude
abrir una tercera foto en esta sesión.

## Qué cambia
- **Fachada del lado de la plaza:** dos plantas aplanadas en claro, siete calles con pilastras de cantera,
  cornisa entre plantas y arriba, pretil con remates de bola, portada central con balcón y espadaña.
- **Nada sale a la explanada:** el paño de la fachada va 1.3 m adentro de la huella para que cornisas,
  balcones y pilastras queden dentro.
- **Sin patio ni cubierta inventados:** el cuerpo es la huella extruida con azotea plana, como hoy.

## Láminas
Antes a la izquierda y después a la derecha, con la misma cámara y escala. El suelo es el relieve de
`centro-terreno` sin cambios, con y = 0 en la esquina más baja de la huella, como asienta la app. El lado de
la plaza está casi a nivel (sus dos esquinas a 0 m) y el suelo sube 5 m hacia la esquina noreste.
![frente](antes-despues-frente.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

En la planta:
- Línea roja: huella 8714.
- Línea negra: Catedral.
- Línea naranja: explanada de la Plaza de Armas, **aproximada**.
- Líneas grises: otras huellas.

| | Actual | Propuesta |
|---|---|---|
| Bytes | 3,148 | 48,504 (objetivo ≤150 KB) |
| Triángulos | 40 | 1,105 (objetivo ≤3,000) |
| Fuera de la huella 8714 | 117.8 m² | 0.3 m² (cornisas en las esquinas) |
| Sobre la explanada (aprox.) | 7.6 m² | 0 m² |

La planta se rasteriza a 10 cm, con 15 cm de tolerancia en el borde.

**App a 390 px** (captura de la app, no lámina): es un build de producción local con la cámara compacta de
la app (FOV 35°). El GLB y el rumbo se sirvieron solo en el navegador de prueba.
- Izquierda: encuadre actual (rumbo 250).
- Centro: la propuesta con ese mismo rumbo. Llega por detrás y solo asoman la espadaña y el pretil.
- Derecha: la propuesta con rumbo 103, que ve la fachada desde la plaza.

Cambiar el rumbo le toca a #396.
![390](preview-390.jpg)

## Aproximado o sin confirmar (`PROTO:`)
- **Explanada:** contorno trazado a mano con el espacio libre entre las huellas y la Av. Hidalgo
  (`explanada.mjs`). No es el polígono de OpenStreetMap (way 556155327) que pide #396, porque este entorno
  no llega a openstreetmap.org. Sirve solo para comprobar que el modelo no la invade, sin moverla.
- **Alturas a ojo**, con el zaguán (~4.8 m) como escala: planta baja 6.4 m, cornisa 13.2 m, pretil 14.2 m,
  espadaña 17.4 m.
- **Calles de la fachada:** se repartieron siete calles en los 41.2 m del lado poniente. Cada una mide
  5.9 m; no está medido.
- **Detalles simplificados:** frontones, balcones y ondas del pretil van en escalones.
- **Sin modelar:** patio, cubierta y las fachadas norte, sur y oriente, porque no hay vista que los
  confirme.
- **Falta:** una vista aérea (patio y cubierta), una foto de la esquina sur con la Catedral que confirme el
  remate en el eje, y el polígono OSM de la plaza.
