# Museo Pedro Coronel: boceto de la maqueta (#408)

Lámina de diseño. No cambia el GLB de la app, las huellas, el relieve, el registro ni el código: la
propuesta vive en esta carpeta (`propuesta.glb`, receta en `propuesta.mjs`) y las láminas se regeneran
con `render.mjs`.

## Qué cambia
- **Se distingue el antiguo colegio jesuita.** La maqueta actual es una caja clara con cubierta de
  terracota: no tiene acceso ni ritmo de vanos y se confunde con el templo de Santo Domingo de al lado.
- **Fachada hacia la plazuela (lado sureste de la huella 7107):** dos plantas color crema con marcos de
  cantera, cuatro ventanas por planta a cada lado del eje, imposta entre plantas y cornisa corrida.
- **Acceso:** portada barroca de cantera al centro, con puerta, entablamento, nicho y pináculos, y un
  frontón triangular sobre la cornisa. Zócalo de piedra y escalinata en el extremo suroeste, donde el
  terreno baja.
- **Sin patio:** la issue pide no reconstruir patios que la referencia no confirme; la cubierta queda
  plana, dentro de la huella (línea roja). El templo (línea gris, huella 8878) no se toca.

## Láminas (misma cámara y escala: antes a la izquierda, después a la derecha)
![frente](antes-despues-frente.jpg)
![oblicua](antes-despues-oblicua.jpg)
![planta](antes-despues-planta.jpg)

**App a 390 px** con el encuadre actual (rumbo 135; build de producción local, la propuesta servida en lugar del GLB solo en el navegador de prueba):
![390](preview-390.jpg)

En el encuadre actual las casas del primer plano tapan casi todo el museo y la fachada no se ve. La
azotea clara se confunde con las casas más que la cubierta de terracota de ahora. Ajustar el encuadre
es otra issue; aquí solo se señala.

| | Actual | Propuesta |
|---|---|---|
| Bytes | 3,388 | 29,580 (tope 300 KB) |
| Triángulos | 32 | 654 (tope 20,000) |

## Fuentes (Wikimedia Commons, consultada el 2026-12-17; solo proporciones, no texturas)
- [Museo Pedro Coronel - Fachada](https://commons.wikimedia.org/wiki/File:Museo_Pedro_Coronel_-_Fachada.JPG), ProtoplasmaKid, CC BY-SA 4.0. Fachada de dos plantas, portada de cantera al centro.

## Aproximado o sin confirmar (`PROTO:`)
- Alturas a ojo: planta baja 6.2 m, cornisa 12.2 m sobre el zócalo. Número y ancho de vanos, aproximados.
- Forma del frontón, nicho y pináculos de la portada: simplificados a partir de una sola foto.
- Cubierta plana supuesta; sin patio porque nada lo confirma. Fachadas laterales y trasera, lisas.
- En la lámina el suelo es plano; en la app el relieve baja hacia el suroeste.
- **Falta:** una vista aérea (cubierta y patios), una foto de la fachada lateral y una desde la plazuela
  que muestre museo y templo juntos.
