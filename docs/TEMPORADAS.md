# Paquetes de temporada

Formato de #211 (épica #210), con lo que aprobó el dueño en la propuesta T (#445, 18 dic 2026). El mapa base no cambia: cada temporada trae un **paquete por año** con sus fechas, su paleta, los efectos del catálogo y sus piezas sobre el mapa. Para el año siguiente se duplica el archivo, se cambian fechas y fuentes y se revisan las piezas.

- **Modelos:** `services/api/app/models/season_packages.py` (Pydantic).
- **JSON Schema:** `services/api/app/fixtures/temporadas/schema.json`, generado de los modelos, para que el front (#212) valide sin leer Python.
- **Paquetes:** `services/api/app/fixtures/temporadas/<seasonId>-<año>.json`. Hoy: las siete temporadas de `src/data/seasons.ts` como ejemplos y `navidad-2026`.
- **Pruebas:** `services/api/tests/test_season_packages.py`.

`src/data/seasons.ts` no cambia: sigue mandando en el chip y en los efectos. Desde #212 la ciudad 3D lee el paquete encendido y dibuja sus piezas (ver «Cómo llega al mapa»).

## Cuándo está encendido un paquete

- `starts` y `ends` son días **inclusivos** en hora de Zacatecas (UTC-6 todo el año).
- El paquete se enciende a las 00:00 de `starts` y se apaga a las **00:00 del día siguiente a `ends`**.
  - `navidad-2026` termina el 6 de enero: se apaga el 7 de enero de 2027 a las 00:00 de Zacatecas (06:00 UTC).
- **Nunca hay dos paquetes encendidos.** Si dos se enciman, gana el de menor `priority`. Dos paquetes que se enciman no pueden tener la misma prioridad: la carga falla.
  - Prioridades de los ejemplos: 0 la carrera (evento único), 10 las fiestas, 20 las temporadas base. Es el mismo orden de `SEASONS`.

## Campos del paquete

JSON en camelCase. Todo paquete de prueba lleva `"_mock": true`.

| Campo | Qué es |
|---|---|
| `schemaVersion` | `1`. |
| `id` | `<seasonId>-<year>` y es el nombre del archivo, p. ej. `navidad-2026`. |
| `seasonId` | La temporada que se repite cada año; igual a `SeasonId` de `seasons.ts`. |
| `year` | Año en que empieza. |
| `name`, `dateLabel` | Textos `{ es, en }`. `dateLabel` solo cuando las fechas no bastan («fin de agosto»). |
| `starts`, `ends` | `AAAA-MM-DD`, inclusivos. |
| `priority` | Entero; menor gana. |
| `provisional` | `true` hasta confirmar la fecha de ese año con la fuente oficial. |
| `source` | `{ note, url?, reviewedAt? }`. |
| `accent` | Color del chip de temporada. |
| `style` | Opcional: `{ id, name, palette }`. La paleta tiene cinco colores con papel fijo: `background`, `wine` (lo sellado), `gold` (líneas), `light` (lo que brilla) y `paper` (para leer). **No reemplaza los tokens de la app.** |
| `sky.forceNight` | Pinta de noche las superficies 2D de temporada. La ciudad 3D no fuerza la noche por temporada: sigue la hora real. |
| `effects[]` | Efectos del catálogo, cada uno una vez: `{ type, params }`. |
| `legendaryDrops` | Las paradas pueden soltar el meteorito legendario (#65, #74). |
| `petOutfit` | Opcional: disfraz de la mascota (#159). |
| `pieces[]` | Adornos sobre el mapa (abajo). |
| `activities[]`, `rewards[]` | Forma mínima. La pantalla con sellos es #446 y las medallas, #447. Debutan con los siete templos en Semana Santa 2027. |

## Catálogo de efectos

Son los que la ciudad 3D ya dibuja hoy desde las banderas de `seasons.ts`.

| `type` | Hoy en `seasons.ts` |
|---|---|
| `petalos` | `petals` |
| `cohetes` | `fireworks` |
| `papelPicado` | `papelPicado` |
| `carrera` | `race` (`params.route: "desfile"`, la ruta de `panamericana.ts`) |
| `lluvia` | sin bandera: `Map3DView` la prende con `season.id === 'lluvias'` |
| `nieve` | nueva (#212, pedidos del dueño del 27 y 28 dic): cae solo por zonas. Alrededor del árbol, la villa o un arco, un círculo de `params.radioM` (45 m si no viene). Con `params.maquetas`, también sobre cada maqueta de `monumentos.json` (`params.radioMaquetasM`, 30 m). Sobre las calles del túnel y las cortinas solo con `params.calles`. Hasta 3000 copos. Con movimiento reducido, se quedan quietos. |

Un efecto nuevo de verdad pide código y una entrada aquí. Un `type` que no esté en el catálogo no pasa la validación.

## Piezas

Todas llevan `id`, `name`, `source`, `verified` y `_mock`.

- **`verified: true`** solo si la fuente dice la pieza y su lugar en texto. Lo que solo se ve en fotos va con `false`.
- Una pieza con `verified: false` dice en `pending` qué falta confirmar. `pending` también sirve en una verificada (p. ej. el punto exacto).

Dónde va una pieza: un **ancla** con `placeId` (un lugar de `services/api/app/fixtures/places.json`) o con `point` (`lat`, `lng` dentro del terreno de la maqueta), nunca los dos. Las calles se nombran como en `public/data/centro-alumbrado.json`.

| `type` | Campos | Cómo la dibuja #212 |
|---|---|---|
| `tunel` | `street`, `toward?` | Arcos seguidos sobre un tramo de calle; reusa el trazo de la ruta de la carrera. |
| `arco` | `model`, `at?` | Un modelo en un punto. |
| `modelo` | `model`, `at`, `heightM?` | Un modelo suelto (el árbol). |
| `zona` | `at`, `models[]`, `skyBeams` | Un área con varios modelos y, si se pide, reflectores al cielo. |
| `cascada` | `streets[]` | Cortinas de luz; reusa los puntos sobre calles de los pétalos. |
| `fachada` | `building`, `model?` | Resalta un edificio; el modelo va delante (el nacimiento). |

`model` es el nombre de un `.glb` que todavía no existe: lo hace #212.

## navidad-2026

Decisiones del dueño (18 y 19 dic 2026): **solo adornos**, en cantera y oro, sobre el mapa actual. Sin recorrido, sellos, medallas, GPS ni noche forzada. El 27 dic sumó **nieve por zonas** (efecto `nieve`).

- **Fechas:** del 1 de diciembre de 2026 al 6 de enero de 2027, como el Festival de Luces «Zacatecas Brilla» ([Gobierno de Zacatecas, 1 dic 2026](https://www.zacatecas.gob.mx/se-ilumina-zacatecas-con-la-navidad-y-el-festival-de-luces-2026/)).
- **Verificadas en el texto de la nota:** el árbol de 27 m, la Villa Navideña con el carrusel de dos pisos (Plaza de Armas) y el Nacimiento Gigante (Palacio de Gobierno).
- **Solo en las fotos:** el túnel de luces de Avenida Hidalgo, el arco con reloj, las cortinas de luz y los arcos de callejón. Van con `verified: false` y su `pending`.
- **Diferencias con `seasons.ts`, que sigue igual por ahora:** allí la Navidad empieza el 16 de diciembre, lleva `night: true` y acento verde.

## Cómo llega al mapa (#212)

- La ciudad 3D pide `GET /api/py/season-packages/active` al abrir. Si la API no contesta en 1.2 s o no tiene la ruta (la preview de cada PR usa la API de producción), lee la copia de `public/data/temporadas/`. `test_local_copies_match_the_fixtures` falla si la copia difiere del paquete de la API.
  - Para un paquete nuevo con respaldo: copia el archivo a `public/data/temporadas/` y súmalo a `LOCAL_PACKAGE_IDS` en `src/data/seasonPackages.ts`.
- Al apagarse el paquete, los adornos se quitan solos aunque la vista siga abierta.
- **PROTO:** `?ahora=2027-01-07T00:00` fija la hora con que se eligen los adornos (sin zona, hora de Zacatecas).
- La ciudad 3D **no cambia la hora ni la luz**: de día se ven las líneas doradas y de noche brillan los focos. Solo la ciudad estilizada dibuja piezas; Google 3D y Cesium las ignoran.
- Para encontrarlas desde la vista aérea (pedido del dueño, 27 dic): los focos miden lo mismo en pantalla a cualquier distancia, cada pieza deja una franja dorada sobre el suelo (la calle del túnel, el contorno de la villa, un disco bajo el árbol) y el árbol lleva un faro en la punta.
- Mientras no existan los `.glb`, las piezas se dibujan con líneas doradas y focos (`src/scene3d/seasonPieces.ts`):

| `type` | Hoy |
|---|---|
| `modelo` | El modelo `arbol-navidad-27m` es un árbol de focos de `heightM` metros con estrella. Otro modelo se salta. |
| `tunel` | Un arco cada 14 m sobre **todos** los tramos de la calle en `centro-alumbrado.json`. PROTO: hasta que el paquete diga el tramo. |
| `arco` | Un arco en su ancla. Con `alleys`, un arco de callejón cada 22 m sobre esos callejones. Sin ninguno, se salta. |
| `zona` | Contorno de focos de 16 m de radio alrededor del ancla. PROTO: hasta que el paquete traiga el área. |
| `cascada` | Lluvia de luces: tiras de focos cada 10 m sobre sus calles y sus `alleys`; sin ninguna, se salta. |
| `fachada` | Se salta hasta elegir el edificio. |

- **Callejones** (`alleys`, pedido del dueño del 28 dic): `{ near, radiusM, roadClasses }`. Son las vías de `centro-calles.json` de esas clases de OSM (`pedestrian`, `living_street`, `steps`, `footway`) cuyo punto medio queda a `radiusM` del ancla; ese archivo no trae nombres. En `navidad-2026`, las cortinas y los arcos de callejón van en los callejones peatonales a 500 m de Plaza de Armas, con `verified: false`, hasta saber cuáles son.
- **Colores por tipo** (pedido del dueño del 28 dic, para que se distingan): árbol verde, villa roja, túnel dorado, arcos de callejón naranjas y lluvia de luces azul hielo, con estrella y faros dorados. Los trazos son tubos con grosor. PROTO: colores a ojo en `KIND_STYLE` de `seasonPieces.ts`; la paleta del paquete ya no colorea las piezas.

- **Celular** (la noche iba lenta en el celular del dueño, 28 dic): con pantalla táctil y lado corto menor de 820 px se usa `LITE_BUDGET` de `seasonPieces.ts`: arcos de callejón cada 32 m con 7 focos, tiras de luz cada 18 m con 4 focos, focos de 7 px, faros de 80 px y hasta 1000 copos de 3 px. En computadora, `FULL_BUDGET` (cada 22 m con 9 focos, tiras cada 12 m con 5, focos de 9 px, hasta 2400 copos). Los focos descartan el borde transparente del halo (`alphaTest`).
  - **PROTO:** `?adornos=ligero` o `?adornos=completo` fijan el presupuesto, y `?adornos=0` apaga los adornos, para comparar con `?stats=1` (fps) y `?hora=noche`.

Cada pieza que se salta lo dice en la consola (`[temporada] navidad-2026: «arco-reloj» no se dibuja: sin lugar`). Ninguna pieza recibe coordenadas que el paquete no tenga.

## Regenerar el JSON Schema

Desde `services/api/`, después de tocar los modelos:

```bash
uv run python -c "import json; from app.models.season_packages import SeasonPackage; print(json.dumps(SeasonPackage.model_json_schema(by_alias=True), ensure_ascii=False, indent=2))" > app/fixtures/temporadas/schema.json
```

La prueba `test_schema_json_is_generated_from_the_models` falla si el archivo se queda atrás.
