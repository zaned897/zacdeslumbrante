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
- **Costado oriente:** muro aplanado claro con contrafuertes y pináculos de cantera, como en las fotos.
- **Sin volumen del museo vecino:** la maqueta actual mete un cuerpo transversal que llena la huella a lo
  ancho; la propuesta se queda dentro de la huella 8878 (línea roja) y no toca la 7107 del Museo Pedro
  Coronel (línea gris).
- **Encuadre:** con el rumbo actual (`focus.heading` 210) la app mira el templo desde atrás. Para ver la
  fachada hace falta ~30. Es un cambio del registro: queda para la implementación, no se hace aquí.

## Láminas (misma cámara y escala: antes a la izquierda, después a la derecha)
![frente](antes-despues-frente.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

**App a 390 px** (build de producción local; la propuesta se sirvió en lugar del GLB y el registro con rumbo 30, solo en el navegador de prueba):
![390](preview-390.jpg)

| | Actual | Propuesta |
|---|---|---|
| Bytes | 8,280 | 42,048 (tope 300 KB) |
| Triángulos | — | 938 (tope 20,000) |

## Fuentes (Wikimedia Commons, consultadas el 2026-12-17; solo para proporciones, no como texturas)
- [Templo de Santo Donigo y bufa al fondo](https://commons.wikimedia.org/wiki/File:Templo_de_Santo_Donigo_y_bufa_al_fondo_-_panoramio.jpg), Alejandro Vega Rdz., 2008, CC BY-SA 3.0. Fachada de frente desde la plazuela.
- [Zacatecas, Santo Domingo](https://commons.wikimedia.org/wiki/File:Zacatecas,_Santo_Domingo.jpg), Tianiser, 2013, CC BY-SA 4.0. Fachada con la cúpula de azulejo asomando.
- [Templo de Santo Domingo Zacatecas](https://commons.wikimedia.org/wiki/File:Templo_de_Santo_Domingo_Zacatecas.jpg), Pau101, 2013, CC BY-SA 3.0. Torre y costado oriente con contrafuertes.
- Datos históricos: [travelbymexico](https://en.travelbymexico.com/zacatecas/places-to-visit/kzacdomingo-amp.html) (jesuitas, 1746–1749, fachada barroca sobria a la plazuela) y [Programa Destinos México](https://programadestinosmexico.com/que-ver/arquitectura-colonial/templo-de-santo-domingo-zacatecas.html) (portada de cantera, basamento que salva la pendiente).

## Aproximado o sin confirmar (`PROTO:`)
- Alturas a ojo desde las fotos (la puerta, ~6 m, como escala): basamento 3.5 m, torres ~31 m y cornisa ~17.5 m sobre la plazuela.
- **Cúpula:** su posición sobre el crucero (a ~41 m de la fachada) y su altura son supuestas; no hallé una vista aérea con licencia. Su azulejo azul y blanco va en terracota, el color de cúpulas de la paleta.
- Cubierta plana de la nave, la cabecera y la sacristía, sin confirmar.
- Escalinata simplificada: un solo tramo que sube del oriente a la puerta, dentro de la huella; la real ocupa la plazuela al frente.
- Costado poniente (pegado al museo) y vanos del costado oriente sin detallar.
- **Falta:** una foto aérea o de dron (o una vista desde el cerro de La Bufa) que muestre la cubierta y la cúpula, y una del costado oriente completo.
