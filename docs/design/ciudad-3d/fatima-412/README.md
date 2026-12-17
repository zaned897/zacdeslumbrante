# Parroquia de Fátima · afinar la maqueta (#412)

> **Réplica para comparar, no para fusionar.** Este boceto rehace el issue #412 desde cero, solo con el issue y `main`, para comparar capacidades con otra entrega del mismo issue. No cambia el GLB de la app, las huellas, el relieve, `monumentos.json` ni el código.

Antecedente: #349 entregó la primera maqueta (`public/models/monumentos/parroquia-fatima.glb`). Método: receta por monumento con `scripts/lib-maqueta.mjs` (#399).

## Qué dicen las fotos y qué falla hoy

Las fotos muestran **una sola torre central de cantera rosa** en la portada, con aguja octagonal alta **del mismo color**, campanario con lancetas pareadas, cuatro pináculos, portada ojival con gablete, nicho y reloj o rosetón; la nave lleva contrafuertes con pináculos y azotea tras pretil, y el crucero sube más que la nave, con hastial, rosetón y techo claro con una flecha.

La maqueta de hoy tiene tres problemas que se leen en móvil:

1. **Dos agujas oscuras** (carbón) en vez de una torre central de cantera.
2. **Las torres quedan al poniente y fuera de la huella**, encima de la calle (ver planta). La portada, según las fotos y la huella, mira al **oriente**.
3. **La caja es un rectángulo de 34 × 16 m girado** que se sale de la cruz latina de la huella (unos 31 × 22 m), con techo a dos aguas oscuro que no se ve en las fotos.

### Por qué la portada mira al oriente

- La huella 5795 es una cruz latina con el brazo largo (17.5 m) al oriente y el corto (5 m) al poniente: la nave larga termina en la entrada y el brazo corto es el presbiterio.
- En la foto tomada desde el observatorio de La Bufa (al noreste, con teleobjetivo, mirando al suroeste) la torre queda cerca y a la izquierda, la nave se aleja a la derecha y el hastial del crucero que mira a la cámara es el del norte. Eso solo cuadra con la torre en el extremo oriente.

- En esa foto la portada mira a la cámara. Los dos observatorios posibles (La Bufa y el de Ingeniería de la UAZ) quedan al oriente de la iglesia, así que la portada no puede mirar al poniente.

Confianza buena, no total. Una vista aérea o de planta con fecha lo cerraría (ver «Qué falta»).

## Antes y después, con la misma cámara y escala

Cada par usa la misma cámara para las dos maquetas. La huella va en rojo y las calles de Overture/OSM en gris.

**Frontal** (desde el oriente, mirando la portada):

![Frontal](fatima-412-frontal.png)

**Oblicua** (desde el noreste, como la foto de La Bufa):

![Oblicua](fatima-412-oblicua.png)

**Planta** (huella encima, norte arriba, escala de 10 m):

![Planta](fatima-412-planta.png)

**Móvil a 390 px** con la cámara compacta de la app (`compactBuildingCamera`: 320 × 0.68 = 218 m, inclinación 68°). El tercer cuadro usa el rumbo sugerido:

![Móvil 390 px](fatima-412-movil-390.png)

Con el `focus` de hoy (rumbo 135°) la cámara llega desde el noroeste y ve el costado y la cabecera. Sugiero **rumbo 240°** para que llegue desde el oriente y vea la portada y el hastial norte. Es solo una nota para cuando se apruebe: aquí no cambia `monumentos.json`.

## Peso

| Maqueta | Bytes | Triángulos | Límite |
|---|---|---|---|
| Hoy (`parroquia-fatima.glb`) | 5,820 | 90 | 300 KB · 20 mil |
| Propuesta (`propuesta.glb`, sin compresión) | 20,564 | 441 | 300 KB · 20 mil |

Con Meshopt pesaría menos; no hace falta para entrar en el límite.

## Cómo regenerar

```bash
node docs/design/ciudad-3d/fatima-412/receta-fatima.mjs     # escribe propuesta.glb y propuesta.json aquí
python3 docs/design/ciudad-3d/fatima-412/render_lamina.py   # escribe las PNG aquí (numpy + Pillow)
```

La receta lee la huella 5795 y avisa si cambió. Las láminas salen de un rasterizador plano propio, sin navegador ni `node_modules`.

## Atajos `PROTO:`

- Alturas estimadas por proporción en fotos, sin medir: nave 14 m, crucero 17 m (cumbrera 22.5), fuste de la torre 31 m, campanario 38 m, punta de la aguja 56 m.
- El crucero es un solo rectángulo que cubre los dos brazos; la huella tiene los brazos algo sesgados.
- El gablete de la puerta sobresale 0.9 m al oriente de la huella.
- Contrafuertes, ventanas, rosetones y reloj son bloques y vanos planos, sin tracería.
- No hay atrio, escalinata ni portal arqueado al frente: quedan fuera de la huella.
- Suelo plano en y = 0 (sin el relieve de la app), luz y campo de visión aproximados a los de la app. No es una captura de la app.

## Qué falta

- **Vista aérea o de planta con fecha** que confirme de qué lado está la portada y si hay atrio al oriente.
- **Alturas medidas** de la torre, la nave y el crucero (o una foto frontal con escala conocida).
- **Foto frontal de la portada** con licencia abierta, para afinar el gablete, el nicho y el reloj.
- **Captura de Ciudad 3D a 390 px** con esta maqueta: necesita instalar las dependencias del proyecto y un navegador sin interfaz.

## Fuentes

- Foto: «Our Lady of Fatima Church, Zacatecas city, Zacatecas state, Mexico 01.jpg», Jesus Lugo para Catedrales e Iglesias, 13 dic 2011, CC BY 2.0, en Wikimedia Commons: https://commons.wikimedia.org/wiki/File:Our_Lady_of_Fatima_Church,_Zacatecas_city,_Zacatecas_state,_Mexico_01.jpg
- Foto: «"Nuestra Señora de Fátima" Church from the Observatory.jpg», Andrés Gil Ron, 6 ago 2017, CC BY-SA 4.0, en Wikimedia Commons: https://commons.wikimedia.org/wiki/File:%22Nuestra_Se%C3%B1ora_de_F%C3%A1tima%22_Church_from_the_Observatory.jpg
- Texto: Ciudades Mexicanas Patrimonio Mundial (ciudadespatrimonio.mx): neogótico de cantera rosa y anaranjada, iniciado en 1950 y concluido en 2000. Otra guía turística habla de «dos esbeltas torres»; las fotos no lo confirman.
- Huella 5795 y calles: Overture Maps y OpenStreetMap (ODbL 1.0), en `public/data/`.

No se copian las fotos al repo: solo se enlazan.
