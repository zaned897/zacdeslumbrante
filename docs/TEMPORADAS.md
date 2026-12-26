# Paquetes de temporada

Formato de #211 (épica #210), con lo que aprobó el dueño en la propuesta T (#445, 18 dic 2026). El mapa base no cambia: cada temporada trae un **paquete por año** con sus fechas, su paleta, los efectos del catálogo y sus piezas sobre el mapa. Para el año siguiente se duplica el archivo, se cambian fechas y fuentes y se revisan las piezas.

- **Modelos:** `services/api/app/models/season_packages.py` (Pydantic).
- **JSON Schema:** `services/api/app/fixtures/temporadas/schema.json`, generado de los modelos, para que el front (#212) valide sin leer Python.
- **Paquetes:** `services/api/app/fixtures/temporadas/<seasonId>-<año>.json`. Hoy: las siete temporadas de `src/data/seasons.ts` como ejemplos y `navidad-2026`.
- **Pruebas:** `services/api/tests/test_season_packages.py`.

`src/data/seasons.ts` no cambia en este paso: el front sigue igual hasta que #212 lea los paquetes.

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

Decisiones del dueño (18 y 19 dic 2026): **solo adornos**, en cantera y oro, sobre el mapa actual. Sin recorrido, sellos, medallas, GPS ni noche forzada.

- **Fechas:** del 1 de diciembre de 2026 al 6 de enero de 2027, como el Festival de Luces «Zacatecas Brilla» ([Gobierno de Zacatecas, 1 dic 2026](https://www.zacatecas.gob.mx/se-ilumina-zacatecas-con-la-navidad-y-el-festival-de-luces-2026/)).
- **Verificadas en el texto de la nota:** el árbol de 27 m, la Villa Navideña con el carrusel de dos pisos (Plaza de Armas) y el Nacimiento Gigante (Palacio de Gobierno).
- **Solo en las fotos:** el túnel de luces de Avenida Hidalgo, el arco con reloj, las cortinas de luz y los arcos de callejón. Van con `verified: false` y su `pending`.
- **Diferencias con `seasons.ts`, que sigue igual por ahora:** allí la Navidad empieza el 16 de diciembre, lleva `night: true` y acento verde.

## Regenerar el JSON Schema

Desde `services/api/`, después de tocar los modelos:

```bash
uv run python -c "import json; from app.models.season_packages import SeasonPackage; print(json.dumps(SeasonPackage.model_json_schema(by_alias=True), ensure_ascii=False, indent=2))" > app/fixtures/temporadas/schema.json
```

La prueba `test_schema_json_is_generated_from_the_models` falla si el archivo se queda atrás.
