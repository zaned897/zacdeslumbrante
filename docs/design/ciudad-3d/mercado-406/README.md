# Mercado González Ortega: boceto de la maqueta (#406)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el código: la
propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`). `medir.mjs` saca las cifras
(`medidas.json`) y `render.mjs` dibuja las láminas.

## Los dos frentes y con qué fotos
| Frente | Calle (OpenStreetMap) | Qué lleva | Foto |
|---|---|---|---|
| Noroeste, rumbo ~310° | Avenida Hidalgo | Muro de cantera con ventanas en arco de tres en tres, pilastras, friso, cornisa y urnas | [Mercado Gonzalez Ortega](https://commons.wikimedia.org/wiki/File:Mercado_Gonzalez_Ortega.JPG), Monis.naty.sofi, 2012, CC BY-SA 3.0 |
| Sureste, rumbo ~130° | Calle Tacuba | Planta de cantera con ventanas enrejadas y, encima, la galería de hierro | [MercadoGonzalezOrtega01](https://commons.wikimedia.org/wiki/File:MercadoGonzalezOrtega01.JPG), Thelmadatter, 2013, CC BY-SA 3.0 |

Hay **una foto por frente**, no dos. Los nombres de las calles son de OpenStreetMap (© colaboradores de
OSM, ODbL 1.0, consultado el 2026-12-20). El relieve concuerda con las fotos: el lado de Tacuba queda 2 a
6 m más abajo, así que ahí se ven las dos plantas, y del lado de Hidalgo la planta alta queda casi a nivel
de calle. Las fotos se usan solo para proporciones, no como texturas.

## Separación de la Catedral
La huella del Mercado (8897) queda a **20.5 m** de la Catedral (huellas 8821, 8826 y 8827), al noreste, del
otro lado de la Plazuela Candelario Huízar. Ni la maqueta actual ni la propuesta pisan la Catedral (0 m²).

## Qué cambia
- **Dos frentes que se distinguen:** la galería de hierro hacia Tacuba (columnas cada 4 m, arcos calados,
  barandal y vidrieras al fondo) y el frente de cantera hacia Hidalgo.
- **Cubierta:** un lucernario oscuro a lo largo del eje (aproximado).
- **Nada sale a la calle:** el cuerpo va de 1.2 a 1.4 m adentro de la huella. La primera versión de este
  PR sacaba 65.9 m² de cornisa y galería a la calle; ahora quedan 0.3 m².

## Láminas
Antes a la izquierda y después a la derecha, con la misma cámara y escala. El suelo es el relieve de
`centro-terreno` sin cambios, con y = 0 en la esquina más baja de la huella, como asienta la app. En las
dos vistas de calle la cámara está 6 m sobre el suelo donde se para.
![frente Hidalgo](antes-despues-frente.jpg)
![frente Tacuba](antes-despues-galeria.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

| | Actual | Propuesta |
|---|---|---|
| Bytes | 6,752 | 57,544 (objetivo ≤150 KB) |
| Triángulos | 112 | 1,320 (objetivo ≤3,000) |
| Fuera de la huella 8897 | 0 m² | 0.3 m² |
| Sobre la Catedral | 0 m² | 0 m² |

La planta se rasteriza a 10 cm, con 15 cm de tolerancia en el borde.

## App a 390 px (captura de la app, no lámina)
Es un build de producción local con la cámara compacta de la app (FOV 35°). El GLB y el encuadre se
sirvieron solo en el navegador de prueba; la cámara de la app no cambia.
![390](preview-390.jpg)

1. **Encuadre actual** (rumbo 135, tilt 58, con la maqueta actual). Se conserva tal cual: las casas de
   enfrente tapan casi todo el Mercado.
2. **La propuesta con el mismo encuadre.** Asoman el lucernario y la cornisa de Hidalgo.
3. **Cámara propuesta: rumbo 315, tilt 40** (mismo alcance). Llega desde Tacuba y deja ver la galería de
   hierro por encima de las casas. Las casas siguen tapando la planta baja.

## Aproximado o sin confirmar (`PROTO:`)
- **Alturas a ojo:** planta baja 5.6 m, cornisa 11.2 m.
- **Fachadas:** el ritmo de pilastras y columnas y el número de vanos son aproximados.
- **Cubierta y lucernario:** supuestos.
- **Extremos:** las fachadas de las puntas van lisas.
- **Falta:**
  - una segunda foto de cada frente;
  - una foto de los extremos;
  - una vista aérea de la cubierta.
