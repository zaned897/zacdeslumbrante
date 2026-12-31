# Parroquia de Fátima · boceto #412

**Propuesta visual, no implementación.** En la maqueta de Ciudad 3D hay dos torres gemelas y oscuras. Las fotos del templo muestran una aguja principal centrada sobre la portada y pináculos más bajos. Ese cambio de silueta es más importante que reproducir cada talla.

![Comparativa frontal y oblicua de la maqueta real y el boceto de Fátima](./fatima-412-comparativa.png)

| Observación | Propuesta |
| --- | --- |
| Portada plana, sin acceso reconocible. | Un arco ojival de tres planos, abertura circular sobre el arco y dos vanos altos. |
| Dos agujas del mismo peso visual. | Una aguja central de cantera; remates laterales subordinados. |
| La nave se lee como una caja. | Mostrar el brazo del crucero y el ritmo de vanos apuntados y contrafuertes en la vista oblicua. |

### Cómo comparar

El antes se renderizó directamente de `public/models/monumentos/parroquia-fatima.glb` en `90fd921`, no se volvió a dibujar. El después es una maqueta de estudio ajena a la app. Los dos pares comparten origen, encuadre ortográfico, escala y luz. El contorno bajo ambos modelos viene de la huella 5795; no representa el relieve. Abrir la lámina a 390 px: distinguir primero la aguja, luego la portada, finalmente los vanos laterales. En Ciudad 3D a ese ancho se puede consultar el estado actual; el boceto no está integrado en el mapa ni pretende reproducir su encuadre por defecto.

### Referencias y límites

- [Foto 01, cuerpo principal y aguja](https://commons.wikimedia.org/wiki/File:Templo_de_Nuestra_Se%C3%B1ora_de_F%C3%A1tima,_Zacatecas,_M%C3%A9xico_01.jpg) y [foto 05, brazo lateral desde la plazoleta](https://commons.wikimedia.org/wiki/File:Templo_de_Nuestra_Se%C3%B1ora_de_F%C3%A1tima,_Zacatecas,_M%C3%A9xico_05.jpg): Luisalvaz, 9 de junio de 2016, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Solo referencias; no se redistribuyen como texturas.
- [Ficha del INAH](https://www.inah.gob.mx/foto-del-dia/templo-de-fatima-una-belleza-neogotica-hecha-de-cantera): planta en cruz, cantera rosa y naranja y cúpula octagonal.
- Maqueta de origen: Zacatecas Deslumbrante, CC0; huella: Overture Maps y OpenStreetMap, ODbL 1.0. La lámina no altera ningún archivo del modelo ni de los datos.
- **PROTO:** alturas y proporciones del boceto estimadas. La posición relativa de la portada y la forma de la cubierta del crucero requieren confirmar una vista frontal tomada desde el eje de acceso y una oblicua elevada desde la parte posterior. Los vanos se simplifican y no se reconstruye la escultura. El esquema no da alturas oficiales ni valida el ajuste de un GLB definitivo.
