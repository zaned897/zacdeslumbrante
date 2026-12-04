# Accesorios regionales de la mascota (#63)

Boceto. Sin código. Completar el primer Pueblo Mágico de un estado le da a la mascota un accesorio **cosmético** de esa región: sin compras ni ventajas. Los dibujos usan el mismo lienzo 100 × 100 que `src/components/pet/AnimalSprite.tsx`, así que se pueden poner encima de cualquier animal. Ninguno usa escudos, logos ni otros símbolos oficiales.

Elegí Zacatecas (el primero, como pidió el dueño al reabrir la issue) y tres vecinos con una prenda reconocible y fuente oficial: Jalisco, San Luis Potosí y Coahuila.

Los SVG están en [`accesorios/`](./accesorios/). En cada fila, el mismo dibujo a **170 px** y a **44 px** (tamaño de la barra).

---

## Zacatecas · Casco de minero

<img src="accesorios/casco-gatito.svg" width="170" alt="Gatito con casco de minero"> <img src="accesorios/casco-gatito.svg" width="44" alt=""> <img src="accesorios/casco-burrito.svg" width="170" alt="Burrito con casco de minero"> <img src="accesorios/casco-burrito.svg" width="44" alt=""> <img src="accesorios/casco-raton.svg" width="170" alt="Ratón de campo con casco de minero"> <img src="accesorios/casco-raton.svg" width="44" alt="">

**Origen.** La ciudad de Zacatecas se fundó en 1546 por una rica veta de plata y fue uno de los grandes centros mineros de la Nueva España ([UNESCO, Centro Histórico de Zacatecas, n.º 676](https://whc.unesco.org/en/list/676)). El casco con lámpara es el de los mineros de hoy, el que se ve al recorrer la Mina El Edén ([Visit México](https://visitmexico.com/en/destino/2272/mina-el-eden)).

## Jalisco · Sombrero charro

<img src="accesorios/charro-perrito.svg" width="170" alt="Perrito con sombrero charro"> <img src="accesorios/charro-perrito.svg" width="44" alt=""> <img src="accesorios/charro-liebre.svg" width="170" alt="Liebre con sombrero charro"> <img src="accesorios/charro-liebre.svg" width="44" alt=""> <img src="accesorios/charro-coyote.svg" width="170" alt="Coyote con sombrero charro"> <img src="accesorios/charro-coyote.svg" width="44" alt="">

**Origen.** La charrería, tradición ecuestre de las comunidades ganaderas de México, está inscrita desde 2016 en la Lista Representativa del Patrimonio Cultural Inmaterial ([UNESCO, 01108](https://ich.unesco.org/en/RL/01108)); la candidatura la respaldó, entre otros, el gobierno de Jalisco ([Embajada de México, SRE](https://embamex.sre.gob.mx/republicadominicana/index.php/comunicados/387-declara-la-unesco-la-charreria-como-patrimonio-cultural-inmaterial-de-la-humanidad)). El dibujo lleva una toquilla de grecas genérica, sin bordados ni emblemas.

## San Luis Potosí · Rebozo de Santa María del Río

<img src="accesorios/rebozo-raton.svg" width="170" alt="Ratón de campo con rebozo"> <img src="accesorios/rebozo-raton.svg" width="44" alt=""> <img src="accesorios/rebozo-gatito.svg" width="170" alt="Gatito con rebozo"> <img src="accesorios/rebozo-gatito.svg" width="44" alt=""> <img src="accesorios/rebozo-burrito.svg" width="170" alt="Burrito con rebozo"> <img src="accesorios/rebozo-burrito.svg" width="44" alt="">

**Origen.** El Congreso de San Luis Potosí declaró el rebozo de Santa María del Río patrimonio cultural intangible del estado (Decreto 0420, 2016; [copia en el SIC de la Secretaría de Cultura](https://sic.cultura.gob.mx/documentos/2200.pdf)). El INAH documenta su tejido en telar de cintura ([INAH, Lugares · Santa María del Río](https://lugares.inah.gob.mx/en/taxonomy/term/55313)). El dibujo sugiere el jaspeado con puntos y el rapacejo (fleco) en una punta.

## Coahuila · Sarape de Saltillo

<img src="accesorios/sarape-coyote.svg" width="170" alt="Coyote con sarape"> <img src="accesorios/sarape-coyote.svg" width="44" alt=""> <img src="accesorios/sarape-perrito.svg" width="170" alt="Perrito con sarape"> <img src="accesorios/sarape-perrito.svg" width="44" alt=""> <img src="accesorios/sarape-liebre.svg" width="170" alt="Liebre con sarape"> <img src="accesorios/sarape-liebre.svg" width="44" alt="">

**Origen.** El sarape de Saltillo, con franjas de colores y rombo central, está en el acervo fotográfico del INAH sobre Saltillo ([INAH, Lugares · Saltillo](https://lugares.inah.gob.mx/en/taxonomy/term/54217)).

**Pendiente:** la declaratoria del sarape como patrimonio cultural inmaterial de Saltillo (Cabildo, 2020) solo la encontré citada en prensa, no en una fuente oficial. Si se usa en la app, hay que conseguir el acta.

---

## Notas de diseño

- Sombrero y casco: las orejas cortas quedan debajo; las largas (burrito, liebre) salen por arriba, para que el animal siga reconocible.
- Rebozo y sarape van en el cuello y no tapan la cara ni las mejoras actuales de la cabeza (corona del meteorito). Sí se encimarían con el collar, el cascabel y el dije: cuando se programe, el accesorio de cuello reemplaza al collar mientras se lleva puesto.
- Colores planos y contornos gruesos para que se lean a 44 px.

## Fuera de este boceto

Programar que la mascota se ponga los accesorios (issue de código aparte tras aprobar), y los demás estados vecinos (Aguascalientes, Durango, Nayarit).

## Fuentes

- UNESCO · Centro Histórico de Zacatecas (n.º 676): https://whc.unesco.org/en/list/676
- Secretaría de Turismo · Visit México, Mina El Edén: https://visitmexico.com/en/destino/2272/mina-el-eden
- UNESCO · Charrería, tradición ecuestre en México (01108): https://ich.unesco.org/en/RL/01108
- SRE · Embajada de México, comunicado 387: https://embamex.sre.gob.mx/republicadominicana/index.php/comunicados/387-declara-la-unesco-la-charreria-como-patrimonio-cultural-inmaterial-de-la-humanidad
- Gobierno de San Luis Potosí · Decreto 0420 (copia en SIC, Secretaría de Cultura): https://sic.cultura.gob.mx/documentos/2200.pdf
- INAH · Lugares, Santa María del Río: https://lugares.inah.gob.mx/en/taxonomy/term/55313
- INAH · Lugares, Saltillo: https://lugares.inah.gob.mx/en/taxonomy/term/54217

Los SVG se generaron con un script a partir de los trazos de `AnimalSprite.tsx`; si se ajusta un accesorio, se edita el SVG directamente.
