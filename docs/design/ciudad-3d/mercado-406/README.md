# Mercado González Ortega: boceto de la maqueta (#406)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el código: la
propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`) y las láminas se regeneran
con `render.mjs`.

## Qué cambia
- **Dos niveles que se leen.** La maqueta actual es un zócalo de cantera con una caja clara encima y
  vigas oscuras: no se ve ni la galería de hierro ni los vanos. La propuesta separa:
  - **Lado sureste (bajo, hacia Tacuba):** planta de cantera con ventanas enrejadas y, encima, la
    **galería de hierro**: columnas delgadas cada 4 m, arcos calados, barandal y vidrieras al fondo.
  - **Lado noroeste (calle alta que pasa frente a la Catedral):** muro de cantera con ventanas en arco
    en grupos de tres entre pilastras, friso, cornisa y remates de urna.
- **Cubierta:** un lucernario oscuro a lo largo del eje (las naves de hierro y vidrio del interior).
- **No invade la calle ni la Catedral:** todo queda dentro de la huella 8897 (línea roja); la Catedral
  (líneas grises) queda al noreste, separada por la calle (ver planta).

## Láminas (misma cámara y escala: antes a la izquierda, después a la derecha)
![frente](antes-despues-frente.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

**App a 390 px** con el encuadre actual (rumbo 135; build de producción local, la propuesta servida en lugar del GLB solo en el navegador de prueba):
![390](preview-390.jpg)

En el encuadre actual las casas de enfrente tapan casi todo el Mercado: se asoman la fachada de cantera
con sus ventanas y el lucernario. La azotea clara se confunde con las casas más que la cubierta oscura de
ahora.

| | Actual | Propuesta |
|---|---|---|
| Bytes | 6,752 | 58,808 (tope 300 KB) |
| Triángulos | 112 | 1,350 (tope 20,000) |

## Fuentes (Wikimedia Commons, consultadas el 2026-12-17; solo proporciones, no texturas)
- [MercadoGonzalezOrtega01](https://commons.wikimedia.org/wiki/File:MercadoGonzalezOrtega01.JPG), Thelmadatter, 2013, CC BY-SA 3.0. Galería de hierro sobre la planta de cantera.
- [Mercado Gonzalez Ortega](https://commons.wikimedia.org/wiki/File:Mercado_Gonzalez_Ortega.JPG), Monis.naty.sofi, 2012, CC BY-SA 3.0. Fachada de cantera de un nivel con ventanas en arco y urnas.
- Historia: [Ciudades Patrimonio](https://ciudadespatrimonio.mx/mercado-gonzalez-ortega/?lang=en) (reconstruido en 1886, incendio en 1901, reapertura en 1902).

## Aproximado o sin confirmar (`PROTO:`)
- **Qué calle ve cada fachada:** lo deduje del trazo (la calle noroeste sigue frente a la Catedral) y del relieve (el lado sureste queda unos 4 m más abajo). No hallé una foto que diga el nombre de la calle.
- Alturas a ojo: planta baja 5.6 m, cornisa 11.2 m. Vanos, ritmo de pilastras y número de columnas, aproximados.
- En la lámina el suelo es plano; en la app el relieve tapa parte del muro noroeste, como en la calle real.
- Cubierta y lucernario, supuestos. Fachadas de los extremos, lisas.
- **Falta:** una foto de la fachada a Av. Hidalgo con la calle reconocible, una de los extremos y una vista aérea de la cubierta.
