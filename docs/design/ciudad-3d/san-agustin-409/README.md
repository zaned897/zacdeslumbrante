# Ex Templo de San Agustín: boceto de la maqueta (#409)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el código: la
propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`). `medir.mjs` saca las cifras
(`medidas.json`) y `render.mjs` dibuja las láminas.

## Hallazgo: la maqueta actual está al revés
La maqueta actual pone la cúpula grande en el extremo sureste, donde está la fachada principal, y una
cupulita en el noroeste. Las fotos muestran lo contrario: la fachada (sureste, hacia la plazuela y el
final de Dr. Hierro) es lisa y sin cúpula, y la cúpula sobre tambor con linternilla y la cúpula menor del
ábside quedan al noroeste. Además, en planta la maqueta actual se sale de la huella hacia el suroeste.

## Cúpula y portada lateral, contrastadas con dos vistas ubicables cada una
| Detalle | Dónde va | Vistas que lo ubican |
|---|---|---|
| Cúpula mayor y cúpula del ábside | Al noroeste: crucero y ábside, lejos de la fachada | 1) Foto de Liawm de la fachada principal: no hay cúpula al frente, solo los dos cubos de torre. 2) Foto «Vista trasera» de Luisalvaz: cúpula sobre tambor con linternilla y, más abajo, la del ábside. |
| Portada lateral | Costado noreste, al **Callejón de San Agustín** | 1) Foto de Liawm de la fachada: los arbotantes salen a la derecha de quien la mira, es decir, al noreste. La foto de Juan Ma Lugo («Fachada lateral derecha») muestra la portada entre esos contrafuertes. 2) Foto de WendyAvilesR: placa «Callejón de San Agustín» en un pilar de arbotante. 3) OpenStreetMap: el Callejón de San Agustín corre pegado al lado noreste de la huella (ways 292460927 y 292665897, ODbL); el lado suroeste colinda con otras huellas y no tiene calle. |

Con eso la orientación de la portada lateral queda **confirmada**: da al Callejón de San Agustín. Lo que
sigue aproximado es su posición a lo largo del costado (entre el segundo y el tercer contrafuerte).

## Qué cambia
- **Cúpulas al noroeste:** cúpula blanca sobre tambor de cantera con ventanas y linternilla; detrás, el
  ábside más bajo con su cúpula menor.
- **Fachada principal (sureste):** centro liso y claro con puerta, óculo y remate curvo, entre dos cubos
  de torre de cantera sin campanario.
- **Portada lateral en el costado noreste:** tablero claro entre contrafuertes, puerta, columnas, relieve
  resumido, entablamento, ventana en arco y escalinata.
- **Sin arbotantes sobre el callejón:** los contrafuertes llegan hasta 15 cm antes del borde de la huella y
  los arbotantes que cruzan el callejón no se modelan (0 m² sobre el callejón).
- **Todo dentro de la huella:** la primera versión de este PR sacaba 40.2 m² (torres hacia la plazuela y
  contrafuertes hacia el callejón); ahora 0 m². La maqueta actual saca 99.8 m².

## Láminas
Antes a la izquierda y después a la derecha, con la misma cámara y escala. El suelo es el relieve de
`centro-terreno` sin cambios, con y = 0 en la esquina más baja de la huella, como asienta la app. El suelo
sube 2.7 m hacia el ábside. En las vistas de calle la cámara está a 4–6 m sobre el suelo donde se para.
![planta](antes-despues-planta.jpg)
![fachada](antes-despues-frente.jpg)
![costado del callejón](antes-despues-lateral.jpg)
![trasera](antes-despues-trasera.jpg)

En la planta, la línea roja es la huella 7033 y la naranja es el eje del Callejón de San Agustín (OSM).

| | Actual | Propuesta |
|---|---|---|
| Bytes | 8,272 | 32,844 (objetivo ≤150 KB) |
| Triángulos | 148 | 734 (objetivo ≤3,000) |
| Fuera de la huella 7033 | 99.8 m² | 0 m² |
| Sobre el callejón (3 m a cada lado del eje) | 0 m² | 0 m² |

La planta se rasteriza a 10 cm, con 15 cm de tolerancia en el borde.

## App a 390 px (captura de la app, no lámina)
Es un build de producción local con la cámara compacta de la app (FOV 35°). El GLB y el encuadre se
sirvieron solo en el navegador de prueba; la cámara de la app no cambia.
![390](preview-390.jpg)

1. **Encuadre actual** (rumbo 135, tilt 58).
2. **La propuesta con el mismo encuadre:** llega por detrás y se ven las cúpulas y el ábside.
3. **Rumbo 307, tilt 40:** se ve la fachada principal sin cúpula al frente.

## Fuentes (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas)
- [Fachada del Ex Templo de San Agustín en Zacatecas](https://commons.wikimedia.org/wiki/File:Fachada_del_Ex_Templo_de_San_Agust%C3%ADn_en_Zacatecas.JPG), Liawm, CC BY-SA 3.0. Fachada lisa entre dos cubos de torre; a la derecha, el costado con arbotantes.
- [Fachada lateral derecha del Ex-Templo de San Agustín](https://commons.wikimedia.org/wiki/File:Fachada_lateral_derecha_del_Ex-Templo_de_San_Agust%C3%ADn.jpg), Juan Ma Lugo, CC BY-SA 3.0. Portada lateral entre contrafuertes.
- [Puerta lateral del ex convento de San Agustín](https://commons.wikimedia.org/wiki/File:Puerta_lateral_del_ex_convento_de_San_Agust%C3%ADn_en_Zacatecas.JPG), Liawm, CC BY-SA 3.0. Detalle de la puerta y el relieve.
- [Ex Templo de San Agustín vista lateral](https://commons.wikimedia.org/wiki/File:Ex_Templo_de_San_Agust%C3%ADn_vista_lateral.jpg), WendyAvilesR, CC BY-SA 4.0. Placa «Callejón de San Agustín» en el pilar de un arbotante.
- [Vista trasera del antiguo templo de San Agustín](https://commons.wikimedia.org/wiki/File:Vista_trasera_del_antiguo_templo_de_San_Agust%C3%ADn,_Zacatecas,_M%C3%A9x.jpg), Luisalvaz, CC BY-SA 4.0. Cúpula mayor, cúpula del ábside y arbotantes.
- Calles: OpenStreetMap, © colaboradores de OSM, ODbL 1.0, consultado el 2026-12-20 (`callejon.mjs`).
- [Antigua Casa de Moneda, vista desde Dr. Hierro](https://commons.wikimedia.org/wiki/File:Antigua_Casa_de_Moneda_de_Zacatecas._Vista_desde_Dr._Hierro._De_fondo_el_Antiguo_Templo_de_San_Agust%C3%ADn..JPG), Pphdez76, CC BY-SA 3.0. El cubo de torre al final de la calle.

## Aproximado o sin confirmar (`PROTO:`)
- **Portada lateral:** su posición a lo largo del costado es aproximada; la orientación está confirmada.
- **Alturas a ojo:** nave 17 m, crucero 20 m, cúpula hasta unos 36 m.
- **Contrafuertes:** su posición es aproximada. Los arbotantes que cruzan el callejón no se modelan.
- **Cubos de torre:** sin campanario, como en la foto de la fachada. Una placa del sitio habla de una
  torre barroca que no vi en las fotos.
- **Óculo:** es cuadrado en la maqueta; en la foto es redondo.
- **Falta:**
  - una vista aérea (cubierta, tambor y arbotantes);
  - una foto del costado suroeste.
