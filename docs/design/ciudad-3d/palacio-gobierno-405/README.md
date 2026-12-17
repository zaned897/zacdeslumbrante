# Palacio de Gobierno: boceto de la maqueta (#405)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el encuadre (#396):
la propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`) y las láminas se
regeneran con `render.mjs`.

## Qué cambia
- **Fachada del lado correcto.** La fachada principal da a la Plaza de Armas, por el lado norte de la
  huella 8714 (mira al rumbo ~14°). La maqueta actual es una caja de cantera sin vanos, y su único
  realce (un cuerpo más alto) cae en otro lado de la huella.
- **Fachada reconocible:** dos plantas aplanadas en claro, siete calles con pilastras de cantera,
  cornisa entre plantas y arriba, pretil ondulado con remates de bola, portada central con balcón y
  espadaña con campana en el eje.
- **Color:** muros claros con cantera solo en pilastras, cornisas y portada, como en las fotos (la actual
  es toda cantera rosa).

## Láminas (misma cámara y escala: antes a la izquierda, después a la derecha)
![frente](antes-despues-frente.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

**App a 390 px** con el encuadre actual (rumbo 250; build de producción local, la propuesta servida en lugar del GLB solo en el navegador de prueba):
![390](preview-390.jpg)

Con el encuadre actual la cámara llega por detrás y la fachada no se ve: sólo asoman la espadaña y el
pretil. Ese cambio le toca a #396. Además, con muros claros el Palacio contrasta menos con las casas
que la caja rosa de ahora: conviene decidirlo en la revisión.

| | Actual | Propuesta |
|---|---|---|
| Bytes | 3,148 | 48,504 (tope 300 KB) |
| Triángulos | — | 1,105 (tope 20,000) |

## Fuentes (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas)
- [Fachada Principal del Palacio de Gobierno del estado de Zacatecas](https://commons.wikimedia.org/wiki/File:Fachada_Principal_del_Palacio_de_Gobierno_del_estado_de_Zacatecas.jpg), Juan Ma Lugo, 2013, CC BY-SA 3.0. Frente completo de la portada y tres calles por lado.
- [Palacio de Gobierno del estado de Zacatecas,](https://commons.wikimedia.org/wiki/File:Palacio_de_Gobierno_del_estado_de_Zacatecas,.jpg), Juan Ma Lugo, 2013, CC BY-SA 3.0. Panorámica desde la plaza, con la Catedral a la derecha (al poniente): de ahí sale que la fachada mira al norte.

## Aproximado o sin confirmar (`PROTO:`)
- Alturas a ojo (zaguán ~4.8 m como escala): planta baja 6.4 m, cornisa 13.2 m, pretil 14.2 m, espadaña 17.4 m.
- Siete calles repartidas en los 49.7 m del lado norte de la huella. La panorámica sugiere que el tramo poniente podría ser otro edificio; no lo pude confirmar.
- Frontones de las ventanas, balcones y ondas del pretil simplificados a escalones.
- Patio interior, cubierta y fachadas laterales y trasera, sin confirmar; quedan lisas.
- **Falta:** una vista aérea (patio y cubierta) y una foto de la esquina oriente.
