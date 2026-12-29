# Grabar una ruta de PlataBús con el celular

Una página para quien sube al camión. Lo que grabes reemplaza en la app la línea aproximada o esquemática de esa ruta y la marca «Grabado en campo» con la fecha (#474).

## Antes de subir
- Usa cualquier app de celular que grabe recorridos y **exporte GPX**. Activa la ubicación precisa y deja el celular con carga.
- Revisa en el [planeador de Seduvot](https://seduvot.zacatecas.gob.mx/SIT/Platabus_V3.html) la clave de la ruta (TR1, AL06…) y de qué extremo sale.

## Qué grabar
- **Empieza a grabar ya arriba del camión**, en su primera parada, y detén la grabación al bajar en la última. **Nunca grabes desde o hasta tu casa ni tu trabajo**: el archivo guarda por dónde pasaste.
- **Un archivo por sentido.** Ida = S1, vuelta = S2. Si solo puedes uno, graba S1.
- **Marca cada parada** donde el camión se detenga a subir o bajar gente: en la app, «agregar punto» o «waypoint», con el nombre del letrero si lo hay (si no, la calle o el lugar más cercano).
- Si el camión se desvía por una obra o un cierre, anótalo y vuelve a grabar otro día.
- No grabes caras, placas ni conversaciones: solo el recorrido.

## Cómo nombrar el archivo
`CLAVE_SENTIDO_AAAA-MM-DD.gpx`, con la fecha de la grabación. Ejemplos: `TR1_S1_2027-01-05.gpx`, `AL06_S2_2027-01-08.gpx`.

## Qué pasa con el archivo
Se pasa por `python3 scripts/gpx-a-trazo.py grabaciones/TR1_S1_2027-01-05.gpx`. El script quita la hora, la altura y el nombre del aparato, recorta las puntas (150 m fuera de la primera y la última parada, o 300 m si no marcaste paradas), quita saltos del GPS y escribe `src/data/platabusGrabados.ts`. Si el nombre, la clave o el recorrido no cuadran, no escribe nada y dice por qué. Los GPX no se suben al repositorio.

## Orden sugerido (por interés turístico)
Propuesta a partir del nombre de cada ruta en el planeador de Seduvot; ajústala con quien conozca el servicio.

1. **TR1 Troncal Zacatecas–Guadalupe:** une el Centro con Plaza Bicentenario y Guadalupe; hoy es aproximada.
2. **AL06 Bracho–Centro:** llega al Centro Histórico desde el norte (hoy esquemática).
3. **AL07 Colinas del Padre–Centro–Depósito:** Centro Histórico desde el sur (esquemática).
4. **AL04 Universidad–Centro:** Centro Histórico (pendiente).
5. **AL05 Villas del Padre–Centro:** Centro Histórico (pendiente).
6. **AL01 UAZ Picones Centro:** Centro Histórico (pendiente).
7. **AL14 Lázaro Cárdenas–Alma Obrera–Feria:** Centro de Ferias y Exposiciones (esquemática).
8. **AL10 Jardines de Sauceda–Centro Gpe.:** Centro de Guadalupe y su museo (esquemática).
9. **AL16 Villas de Bugambilias–Centro Gpe.:** Centro de Guadalupe (pendiente).
10. **AL25 Osiris Guadalupe centro:** Centro de Guadalupe (esquemática).
11. **TR2 Troncal Guadalupe–Cieneguillas:** la segunda troncal (esquemática).
12. **AL03 Ciudad administrativa:** trámites del Gobierno del Estado (pendiente).
13. **El resto de las alimentadoras**, en el orden que convenga en campo.
