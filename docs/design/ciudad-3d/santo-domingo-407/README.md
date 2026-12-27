# Templo de Santo Domingo: boceto de la maqueta (#407)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve ni el código: la propuesta vive en
esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`) y las láminas se regeneran con `render.mjs`.

## Qué cambia
- **La fachada estaba al revés.** La maqueta actual pone la torre en la cabecera (noreste) y la cúpula
  junto a la plazuela. En las fotos la fachada mira a la plazuela (suroeste, rumbo ~211°) con **dos
  torres**, y la cúpula queda detrás, sobre el crucero.
- **Fachada reconocible:** dos torres de cantera con dos cuerpos de campanario y cupulín; portada barroca
  de dos cuerpos con puerta, ventana del coro y remate escalonado con pináculos; basamento con escalinata
  y atrio angosto.
- **Costado oriente:** muro aplanado claro con contrafuertes y pináculos de cantera, como en las fotos. El
  muro va 1.4 m adentro de la huella para que los contrafuertes no salgan a la calle.
- **No se monta sobre el museo:** la maqueta actual mete un cuerpo transversal y pisa 5 m² de la huella
  7107 del Museo Pedro Coronel; la propuesta queda dentro de la huella 8878 (línea roja) y no toca la 7107
  (línea negra). Ver la planta y `medidas.json`.
- **Encuadre:** con el rumbo actual (`focus.heading` 210) la app mira el templo desde atrás. Para ver la
  fachada hace falta ~30. Es un cambio del registro: queda para la implementación, no se hace aquí.

## Hacia dónde mira la fachada y con qué fotos se decidió
La portada mira a la **Plazuela de Santo Domingo, al suroeste (rumbo ~211°)**, perpendicular al lado corto
de la huella 8878 que da a la plazuela.
- **Portada y dos torres:** foto de Alejandro Vega Rdz. tomada desde la plazuela: la portada queda de frente,
  entre las dos torres, con el cerro de La Bufa detrás (al oriente). Ubica las torres en las esquinas de la
  fachada, a ambos lados de la portada.
- **Cúpula:** foto de Tianiser: la cúpula de azulejo asoma detrás de la fachada, así que va hacia la
  cabecera (noreste) y no junto a la plazuela. **Su distancia a la fachada no se puede medir en estas fotos:
  es aproximada.**
- **Costado oriente:** foto de Pau101: torre y costado con contrafuertes hacia la calle.

## Medidas (`node docs/design/ciudad-3d/santo-domingo-407/medir.mjs` → `medidas.json`)
Planta rasterizada a 10 cm; «fuera» cuenta lo que cae a más de 15 cm del polígono 8878.

| | Actual | Propuesta |
|---|---|---|
| Bytes | 8,280 | 41,968 (objetivo ≤150 KB) |
| Triángulos | 148 | 936 (objetivo ≤3,000) |
| Planta del modelo | 1,760 m² | 2,131 m² (huella: 2,133 m²) |
| Fuera de la huella 8878 | 95.5 m² | 0 m² |
| Sobre la huella 7107 del museo | 5 m² | 0 m² |

**Relieve real:** las láminas usan `centro-terreno` sin cambios, con y = 0 en la esquina más baja de la
huella (la de la plazuela), como asienta la app la maqueta. El suelo sube hacia la cabecera: unos 3 m a mitad
de la nave y de 4.6 a 9.3 m en las esquinas del fondo. La cornisa (17.5 m sobre la esquina baja) queda a
unos 16–17 m sobre la plazuela y a 8–13 m sobre el suelo de la cabecera; el basamento de 3.5 m se hunde en la
ladera detrás de la mitad de la nave.

## Láminas (misma cámara y escala: antes a la izquierda, después a la derecha)
![frente](antes-despues-frente.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

**App a 390 px** (captura de la app, no lámina: build de producción local con la cámara compacta de la app,
FOV 35°). Izquierda, el encuadre actual. Al centro, la propuesta con el mismo rumbo 210: se ve por detrás.
A la derecha, la propuesta con rumbo 30. El GLB y el rumbo se sirvieron solo en el navegador de prueba.
![390](preview-390.jpg)

## Fuentes (Wikimedia Commons, consultadas el 2026-12-17; solo para proporciones, no como texturas)
- [Templo de Santo Donigo y bufa al fondo](https://commons.wikimedia.org/wiki/File:Templo_de_Santo_Donigo_y_bufa_al_fondo_-_panoramio.jpg), Alejandro Vega Rdz., 2008, CC BY-SA 3.0. Fachada de frente desde la plazuela.
- [Zacatecas, Santo Domingo](https://commons.wikimedia.org/wiki/File:Zacatecas,_Santo_Domingo.jpg), Tianiser, 2013, CC BY-SA 4.0. Fachada con la cúpula de azulejo asomando.
- [Templo de Santo Domingo Zacatecas](https://commons.wikimedia.org/wiki/File:Templo_de_Santo_Domingo_Zacatecas.jpg), Pau101, 2013, CC BY-SA 3.0. Torre y costado oriente con contrafuertes.
- Datos históricos: [travelbymexico](https://en.travelbymexico.com/zacatecas/places-to-visit/kzacdomingo-amp.html) (jesuitas, 1746–1749, fachada barroca sobria a la plazuela) y [Programa Destinos México](https://programadestinosmexico.com/que-ver/arquitectura-colonial/templo-de-santo-domingo-zacatecas.html) (portada de cantera, basamento que salva la pendiente).

## Aproximado o sin confirmar (`PROTO:`)
- Posición de las torres: confirmada a ambos lados de la portada; su tamaño en planta (6.5 × 6.5 m) es a ojo.
- Alturas a ojo desde las fotos (la puerta, ~6 m, como escala): basamento 3.5 m, torres ~31 m y cornisa ~17.5 m sobre la plazuela.
- **Cúpula:** su posición sobre el crucero (a ~41 m de la fachada) y su altura son supuestas; no hallé una vista aérea con licencia. Su azulejo azul y blanco va en terracota, el color de cúpulas de la paleta.
- Cubierta plana de la nave, la cabecera y la sacristía, sin confirmar.
- Escalinata simplificada: un solo tramo que sube del oriente a la puerta, dentro de la huella; la real ocupa la plazuela al frente.
- Costado poniente (pegado al museo) y vanos del costado oriente sin detallar.
- **Falta:** una foto aérea o de dron (o una vista desde el cerro de La Bufa) que muestre la cubierta y la cúpula, y una del costado oriente completo.
