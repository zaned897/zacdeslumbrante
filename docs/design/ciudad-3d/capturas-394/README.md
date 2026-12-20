# Teatro Fernando Calderón · fachada y cubierta (#394)

Maqueta: `public/models/monumentos/teatro-calderon.glb`, generada con `scripts/gen-maqueta-teatro-calderon.mjs` (usa `scripts/lib-maqueta.mjs`). Huella 7077. Posición, rotación y escala sin cambios. Antecedente: #337.

## De qué lado está la fachada y cómo se decidió

La fachada mira al **sureste, hacia Av. Hidalgo**. Es el lado corto de la huella entre los vértices 0 y 1 (26.6 m).

- La dirección es Av. Hidalgo 501, junto al Mercado González Ortega ([Wikivoyage, Zacatecas](https://en.wikivoyage.org/wiki/Zacatecas)).
- En los datos del repo, Av. Hidalgo (alumbrado y calles de Overture/OSM) corre a unos 9 m de ese lado y en paralelo a él. Los otros lados dan a callejones o a edificios vecinos.
- La portada de la planta baja sigue la descripción de [Wikipedia](https://es.wikipedia.org/wiki/Teatro_Calder%C3%B3n_(Zacatecas)): cinco puertas en arco de medio punto, cuatro columnas adosadas de capitel jónico, dos pilares en los extremos y un entablamento con cornisa. Obra de George E. King, de 1891 a 1897 ([INAH](https://www.inah.gob.mx/foto-del-dia/teatro-calderon-de-zacatecas-renacimiento-de-espacio-cultural)).

Las fotos y los textos sirven solo de referencia. No se usan como texturas ni se copian al repo.

## Referencias para orientarse

Las láminas muestran, aclaradas y con rótulo, las maquetas del **Mercado González Ortega** (al este, cruzando Av. Hidalgo) y de la **Catedral** (al noreste), además de **Av. Hidalgo**.

![Ubicación](ubicacion.png)

## Antes y después, con la misma cámara y escala

Cada par usa la misma cámara para las dos maquetas, sobre el relieve real de `centro-terreno`. La huella va en rojo y las calles en gris.

**Frente**, desde Av. Hidalgo (rumbo 311°):

![Frente](antes-despues-frente.png)

**Oblicua**, desde el este, con el Mercado delante:

![Oblicua](antes-despues-oblicua.png)

**Planta**, con norte arriba y escala de 10 m:

![Planta](antes-despues-planta.png)

**App a 390 px**, tras tocar el marcador (build de producción local, con la cámara móvil de `main`):

![App 390 px](preview-390.jpg)

## Peso, triángulos y huella

| Maqueta | Bytes | Triángulos | Fuera de la huella |
|---|---|---|---|
| Antes (`main`) | 3,288 | 30 | 48.8 m² |
| Después | 38,448 | 866 | 0.0 m² |

El objetivo es ≤150 KB y ≤3,000 triángulos. El tope del repo es 300 KB y 20 mil.

«Fuera de la huella» es la planta del modelo que cae fuera del polígono 7077. La mide `render_lamina.py` a 10 cm, con 15 cm de tolerancia en el borde. La maqueta anterior se salía hacia la calle del noroeste. En la nueva, la fachada va 1 m adentro del paño, así que cornisas, balcones y columnas caen sobre la línea de la huella.

## Alturas sobre el relieve real

La app asienta el modelo en la esquina más baja de la huella: la del suroeste de la fachada, a 2,424 m. El terreno sube unos 4 m hacia el fondo. Por eso la receta mide cada cuerpo desde su propio suelo y lo imprime al generarse:

| Cuerpo | Suelo sobre la esquina más baja |
|---|---|
| Fachada | 0 m |
| Muros laterales | 1.5 m |
| Sala | 1.0 m |
| Caja escénica | 2.9 m |

## Cómo regenerar

```bash
node scripts/gen-maqueta-teatro-calderon.mjs                    # escribe el .glb e imprime la entrada
python3 docs/design/ciudad-3d/capturas-394/render_lamina.py     # láminas y m² fuera (numpy + Pillow)
node scripts/check-monumentos.mjs
```

`render_lamina.py` toma el modelo de antes de `origin/main` con `git show` (o de la rama que le pases), así que no hay un segundo GLB en el repo. Está adaptado del de #412 (`fatima-412`).

## Atajos `PROTO:`

- Alturas a ojo, sin medición ni planos: planta baja 7.4 m, cornisa 15.6 m, ático 19.2 m, sala 13 m con cumbrera a 17 m, caja escénica 20 m.
- El cuerpo superior, la balaustrada y el ático central son aproximados: ventanas en arco con balcón, alineadas con las puertas.
- **Cubierta sin confirmar.** No encontré una vista elevada con licencia abierta. La sala a dos aguas y la caja escénica más alta son una suposición.
- El suelo sube 1.1 m de un extremo al otro de la fachada. En el extremo noreste de la portada, la base de las puertas queda un poco bajo el terreno.

## Qué falta

- Una vista aérea o elevada con fecha y licencia que confirme la cubierta.
- Las alturas medidas de la fachada, o una foto frontal con escala conocida.
- La revisión visual de Eduardo.
