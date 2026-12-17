# Ex Templo de San Agustín: boceto de la maqueta (#409)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el código: la
propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`) y las láminas se regeneran
con `render.mjs`.

## Hallazgo: la maqueta actual está al revés
La maqueta actual pone la cúpula grande en el extremo sureste, donde está la fachada principal, y una
cupulita en el noroeste. Las fotos muestran lo contrario: la fachada (sureste, hacia la plazuela y el
final de Dr. Hierro) es lisa y sin cúpula, y la cúpula sobre tambor con linternilla y la cúpula menor del
ábside quedan al noroeste. Además, en planta la maqueta actual se sale de la huella hacia el suroeste.

## Qué cambia
- **Portada lateral en el costado noreste**, el que da al Callejón de San Agustín: un tablero claro
  entre dos contrafuertes macizos, puerta, columnas, el relieve de la conversión resumido en un solo
  volumen, entablamento, ventana en arco arriba y escalinata. Es la cara que se ve en la oblicua.
- **Contrafuertes del costado noreste:** cuatro bloques de cantera; la huella se ensancha justo ahí.
- **Fachada principal (sureste):** centro liso y claro con puerta, óculo y remate curvo, entre dos cubos
  de torre de cantera sin campanario, con remate.
- **Crucero y ábside:** cúpula blanca sobre tambor de cantera con ventanas y linternilla; detrás, el
  ábside más bajo con su cúpula menor.
- El relieve se resume en volúmenes, sin texturas, para que se lea a 390 px.

## Láminas (misma cámara y escala: antes a la izquierda, después a la derecha)
![frente](antes-despues-frente.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

**App a 390 px** (build de producción local; la propuesta y el rumbo se sirvieron solo en el navegador de prueba):
![390](preview-390.jpg)

Con el encuadre actual (rumbo 135) la cámara mira desde el noroeste: se ven las cúpulas y el ábside,
pero no la fachada ni la portada lateral. Con rumbo 260 se asoma la fachada, aunque las casas tapan el
costado. Ajustar el encuadre es otra issue; aquí solo se señala.

| | Actual | Propuesta |
|---|---|---|
| Bytes | 8,272 | 32,812 (tope 300 KB) |
| Triángulos | 148 | 734 (tope 20,000) |

## Fuentes (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas)
- [Fachada del Ex Templo de San Agustín en Zacatecas](https://commons.wikimedia.org/wiki/File:Fachada_del_Ex_Templo_de_San_Agust%C3%ADn_en_Zacatecas.JPG), Liawm, CC BY-SA 3.0. Fachada lisa entre dos cubos de torre; a la derecha, el costado con arbotantes.
- [Fachada lateral derecha del Ex-Templo de San Agustín](https://commons.wikimedia.org/wiki/File:Fachada_lateral_derecha_del_Ex-Templo_de_San_Agust%C3%ADn.jpg), Juan Ma Lugo, CC BY-SA 3.0. Portada lateral entre contrafuertes.
- [Puerta lateral del ex convento de San Agustín](https://commons.wikimedia.org/wiki/File:Puerta_lateral_del_ex_convento_de_San_Agust%C3%ADn_en_Zacatecas.JPG), Liawm, CC BY-SA 3.0. Detalle de la puerta y el relieve.
- [Ex Templo de San Agustín vista lateral](https://commons.wikimedia.org/wiki/File:Ex_Templo_de_San_Agust%C3%ADn_vista_lateral.jpg), WendyAvilesR, CC BY-SA 4.0. Placa «Callejón de San Agustín» en el pilar de un arbotante.
- [Vista trasera del antiguo templo de San Agustín](https://commons.wikimedia.org/wiki/File:Vista_trasera_del_antiguo_templo_de_San_Agust%C3%ADn,_Zacatecas,_M%C3%A9x.jpg), Luisalvaz, CC BY-SA 4.0. Cúpula mayor, cúpula del ábside y arbotantes.
- [Antigua Casa de Moneda, vista desde Dr. Hierro](https://commons.wikimedia.org/wiki/File:Antigua_Casa_de_Moneda_de_Zacatecas._Vista_desde_Dr._Hierro._De_fondo_el_Antiguo_Templo_de_San_Agust%C3%ADn..JPG), Pphdez76, CC BY-SA 3.0. El cubo de torre al final de la calle.

## Aproximado o sin confirmar (`PROTO:`)
- **Qué costado tiene la portada lateral:** lo deduje de las fotos (los arbotantes del Callejón de San
  Agustín aparecen junto a la fachada, a su derecha, y la portada está entre esos contrafuertes) y del
  ensanche de la huella. Ninguna foto ni texto que hallé dice «norte» o nombra la calle.
- Alturas a ojo: nave 17 m, crucero 20 m, cúpula hasta unos 36 m. Posición de contrafuertes y portada,
  aproximada.
- Los arbotantes que cruzan el callejón quedan fuera de la huella: no se modelan.
- Los cubos de torre se dejan sin campanario, como en la foto de la fachada; una placa del sitio habla
  de una torre barroca que no vi en las fotos.
- El óculo es cuadrado en la maqueta; en la foto es redondo. Suelo plano en la lámina; en la app el
  terreno sube unos 4 m hacia el ábside.
- **Falta:** una vista aérea (cubierta, tambor y arbotantes), una foto del costado suroeste y una del
  costado noreste completo con el callejón.
