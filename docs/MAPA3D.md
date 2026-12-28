# Ciudad 3D estilo juego — arquitectura

Objetivo: un recorrido 3D animado sobre la arquitectura real de Zacatecas, con mecánicas tipo Pokémon Go (avatar, descubrir lugares, colección), donde sea fácil enchufar recomendaciones, fotos, avatares y animaciones. Web app primero (navegador móvil); app nativa después, si el demo lo justifica.

Ábrelo en `http://localhost:3000/#3d` (o con el botón **Ciudad 3D** del encabezado). Con `VITE_MAPS_API_KEY` (Maps JavaScript API) se ve fotorrealista; sin llave, estilizada.

## Capas

```
 UI (React)                 src/components/Map3DView.tsx   tarjetas, HUD, botones
   │ usa
 Contrato                   src/types/scene3d.ts           SceneEngine · SceneLayer · ScenePoi · Tour
   │ implementan
 Motor 3D                   src/scene3d/googleMaps3dEngine.ts   (mañana: cesiumEngine.ts, threeEngine.ts)
 Capas de contenido         src/scene3d/layers/*.ts        lugares, fotos, recomendaciones, retos
   │ leen
 Datos                      src/data/*.ts (mock) · /api/py/* (FastAPI, services/api)
```

- **Motor (`SceneEngine`)**: monta la escena, pinta puntos, mueve la cámara (`flyTo`, `orbit`), dibuja rutas. La UI nunca habla con Google/Cesium/Three directamente, así que cambiar de motor es escribir otra clase con la misma interfaz.
- **Capa (`SceneLayer`)**: una función `load()` que devuelve `ScenePoi[]`. Es el punto de enchufe para todo lo nuevo. Una capa puede leer `src/data/` o llamar a `/api/py/...`.
- **Recorrido (`Tour`)**: lista de paradas con cámara, pausa y subtítulo es/en. Hoy en `src/data/tours3d.ts`; luego desde `GET /api/py/tours`.

## Motor elegido para el primer mock

**Google Maps 3D** (`Map3DElement` de Maps JavaScript API, librería `maps3d`): muestra los Photorealistic 3D Tiles de la ciudad real, usa la misma llave que el mapa 2D y ya trae marcadores 3D, polilíneas, vuelos de cámara y modelos `.glb` (`Model3DElement`).

Desde #127 la vista abre por defecto en la ciudad estilizada de three.js, haya o no llave: es la vista normal, no un respaldo. Google Maps 3D se elige a mano con `?engine=google#3d` y Cesium con `?engine=cesium#3d`; las dos necesitan llave.

Límites conocidos, que abren issues:
- `Model3DElement` no reproduce animaciones glTF. Para el avatar que camina está **CesiumJS** (`src/scene3d/cesiumEngine.ts`, mismos 3D Tiles vía Map Tiles API): `?engine=cesium#3d`. Comparativa en `docs/poc/motor-3d.md`; `?stats=1` muestra tiempos y fps.
- Si Google rechaza la llave (dominio no autorizado, API sin habilitar) o no hay 3D Tiles, la vista cae sola a three.js y muestra el código de error de Google.
- Cuesta por carga de mapa y necesita red. **Sin llave** (o con `?engine=three`) entra `src/scene3d/threeOsmEngine.ts`: ciudad estilizada con three.js y 6,861 huellas reales de edificios (`public/data/centro-edificios.json`, Overture Maps 2026-10-21: OpenStreetMap + Microsoft + Google Open Buildings, ODbL). Relieve real de AWS Terrain Tiles (SRTM, cuadrícula de 10 m; `scripts/gen-terrain.py` → `public/data/centro-terreno.*`), calles de OpenStreetMap vía Overture (`public/data/centro-calles.json`) y alturas estimadas por tamaño de huella. El fondo sigue la hora de Zacatecas sin interruptor (#128): día, tarde (17:30–19:30) y noche (19:30–06:30), ventana fija `PROTO:` en `src/scene3d/timeOfDay.ts`; cambia sola al cruzar un corte. Para probar: `?hora=dia` (o `tarde`, `noche`; `?noche=1` también vale). ![Día, tarde y noche](design/ciudad-3d/hora-128.png) De noche la ciudad queda oscura y solo se alumbran las calles principales del centro (#136): la lista y su traza salen de OpenStreetMap por nombre (`scripts/gen-alumbrado.py` → `public/data/centro-alumbrado.json`); para cambiarla, edita `CALLES` en el script y vuelve a correrlo. De noche también sale el cielo real (#197): estrellas hasta magnitud 5.5 y las líneas de las constelaciones, giradas con la hora sideral de Zacatecas (`src/scene3d/starSky.ts`; datos de d3-celestial, BSD-3, estrellas de XHIP/Hipparcos: `scripts/gen-cielo.py` → `public/data/cielo.json`). «Mirar el cielo» sube la cámara al Cerro de la Bufa, mira al suroeste y deja girar la vista arrastrando; muestra los nombres de las constelaciones principales y de las estrellas más brillantes. Si no es de noche en Zacatecas (p. ej. con `?hora=noche`), enseña el cielo de hoy a las 22:00. ![Cielo desde la Bufa](design/ciudad-3d/cielo-197.png)
- Licencia: los 3D Tiles de Google no se pueden cachear ni extraer; se muestran en vivo con atribución.

## Rendimiento (motor three.js)
- **Recorte por mosaicos** (`src/scene3d/tiles.ts`): relieve, edificios y calles se dibujan como 8×8 mosaicos que comparten los búferes de la malla original; la malla original sigue siendo la de referencia (clics, gálibo, nivelado de vías) y solo se oculta mientras se dibuja. La vegetación va en celdas de 1 km.
- **Luces puntuales:** con intensidad 0 se ocultan (`visible = false`); three.js mete cada luz visible en el shader de todo lo iluminado aunque no aporte nada. Si agregas una luz, haz lo mismo.
- **Sombras** (`?clima=soleado|nublado`): `shadowMap.autoUpdate` está apagado; se redibuja solo si cambia el sol o lo que proyecta sombra.
- **Resolución adaptable** (`src/scene3d/adaptiveResolution.ts`): tope de pixel ratio 2; si el fps se queda bajo 45 baja a 1.5, 1.25 y 1. `?dpr=1.5` lo fija.
- **Medir:** `?stats=1` muestra fps, tiempo por cuadro (mediana y p95), draw calls, triángulos y pixel ratio. Combínalo con `?vidrio=0` (sin blur) o `?dpr=1` para aislar costos.

## Cómo agregar algo nuevo

**Una capa** (fotos, recomendaciones, retos):
1. Crea `src/scene3d/layers/miCapa.ts` que exporte un `SceneLayer`.
2. Devuelve `ScenePoi` con `kind` adecuado y `isMock: true` si los datos son de ejemplo.
3. Regístrala en `src/scene3d/layers/index.ts`. Con `toggleable: true` sale un interruptor en el HUD de Explorar; `load(context)` recibe la posición del jugador y los lugares visitados, y `reloadOnDiscover: true` la recarga al descubrir un lugar (así funciona `recommendationsLayer`).
4. Si los datos vienen de Python: endpoint en `services/api/` + fixture en `services/api/app/fixtures/` + contrato en `docs/API.md`.

**Un recorrido**: agrega un `Tour` en `src/data/tours3d.ts` usando `placeId` de `src/data/places.ts`. Los subtítulos deben salir de datos documentados (descripciones de `places.ts` o fuentes de la base de conocimientos), nunca inventados.

**Una temporada o fiesta** (#68): agrégala en `src/data/seasons.ts` con `provisional: true` y su fuente por confirmar. `activeSeason(fecha)` la activa; sus banderas (`night`, `petals`, `fireworks`, `papelPicado`, `legendaryDrops`) deciden qué pinta la vista: la noche y los pétalos van en el motor (`setSeason`, opcional), el papel picado y los cohetes en `src/scene3d/SeasonOverlay.tsx`. Un recorrido con `season` solo se ofrece en esa temporada. Un evento de un solo año lleva `year` y `provisional: false` con `sourceUrl` oficial (p. ej. la Carrera Panamericana del 22 de oct de 2026, datos en `src/data/panamericana.ts`). Para probar: `?temporada=muertos` (o `feria`, `panamericana`, `ninguna`).

**Un avatar**: modelo `.glb` low-poly (< 2 MB, solo PBR básico, sin extensiones glTF), con licencia libre anotada, en `public/models/avatars/`.

**Un motor**: clase nueva que implemente `SceneEngine`, elegida en `Map3DView` (p. ej. por `?engine=cesium`).

**Un monumento**: ver la sección siguiente.

## Cómo aportar un monumento

Un monumento cambia sus huellas extruidas por un modelo `.glb` cuando la cámara se acerca (#227).

- La ciudad sale primero con las huellas.
- El modelo se pide solo con el monumento en cuadro y la cámara a menos de 800 m (`MONUMENT_NEAR_M` en `src/scene3d/monuments.ts`). Mientras la cámara siga cerca, el modelo reemplaza las huellas. Las maquetas de mayor detalle pueden usar `loadOnSelect: true`: al hacer zoom se conserva la silueta; el GLB se pide solo al tocar el punto o su bloque. Al cerrar se restaura la silueta y el GLB ya cargado se reutiliza durante la misma sesión de Ciudad 3D.
- Al alejarse a más de 880 m vuelven las huellas.
- Sin `public/data/monumentos.json`, la ciudad se ve igual.

Se aporta un monumento por PR:

1. **Modélalo** en Blender u otro programa:
   - 1 unidad = 1 m, el norte hacia +Y y el piso en Z = 0;
   - el origen va donde lo pondrá `position`, por lo general el centro de su huella;
   - sin texturas: el color va en los materiales, con la paleta de la maqueta (cantera `#C98B78`, caliza `#E7DCC9`).

   Exporta glTF binario (`.glb`) con «+Y Up». La fuente de Blender no se sube: `*.blend` está en `.gitignore`.
2. **Comprímelo con Meshopt.** El motor aún no lee Draco ni texturas KTX2.
   ```bash
   npx @gltf-transform/cli optimize mi-monumento.glb public/models/monumentos/<id>.glb --compress meshopt --palette false
   ```
   Con `--palette false` los colores se quedan en los materiales en vez de pasar a una textura. `npx @gltf-transform/cli inspect <archivo>` muestra los triángulos de cada malla (columna `glPrimitives`).
3. **Revisa el presupuesto:** 300 KB y 20 mil triángulos por modelo. El mismo chequeo corre en CI y falla si un modelo se pasa.
   ```bash
   node scripts/check-monumentos.mjs
   ```
4. **Regístralo** en `public/data/monumentos.json`. Así va la Catedral de prueba:
   ```json
   {
     "id": "catedral",
     "buildingIds": [8821, 8826, 8827],
     "model": "/models/monumentos/catedral-prueba.glb",
     "position": { "lat": 22.775586, "lng": -102.572145 },
     "rotation": 22.1,
     "scale": 1,
     "license": "CC0 1.0; medidas de las huellas de Overture Maps y OpenStreetMap (ODbL 1.0)",
     "author": "Modelo de prueba de zacdeslumbrante",
     "poiId": "catedral-zacatecas",
     "focus": { "heading": 135, "tilt": 60, "range": 400 }
   }
   ```
   - **`buildingIds`:** el lugar de cada huella que reemplaza en `buildings` de `public/data/centro-edificios.json`.
     - Para encontrarlas, `node scripts/check-monumentos.mjs --huellas <lat> <lng>` lista las huellas a menos de 80 m, de la más cercana a la más lejana.
     - Si se regenera `centro-edificios.json`, esos números cambian. El chequeo avisa si una huella queda a más de 100 m del monumento, pero una huella vecina no la nota: revisa la lista a mano.
   - **`position`:** dónde va el origen del modelo. Su base se asienta en la esquina más baja de sus huellas, como cada huella en pendiente.
   - **`rotation`:** grados en sentido horario vistos desde arriba. Con 0, el norte del modelo apunta al norte.
   - **`scale`:** 1 si el modelo está en metros.
   - **`license` y `author`:** obligatorios, con licencia libre. La tarjeta del lugar los muestra como «Maqueta: autor · licencia».
   - **`loadOnSelect`** (opcional): actívalo para un GLB detallado y define también `poiId`. La Catedral es el primer ejemplo; las maquetas ligeras existentes siguen por distancia.
   - **`poiId`** (opcional): el id del lugar en `src/data/places.ts` o `src/data/centroPoints.ts`. Con él, tocar su marcador o su bloque elige el monumento (#334). Un lugar cuyo punto cae dentro de las huellas también lo elige.
   - **`focus`** (opcional): el encuadre al elegirlo: `heading` (rumbo en grados, 0 = norte), `tilt` (0 = desde arriba, hasta 85) y `range` (30 a 2500 m, los topes de la cámara). Sin él: 300 m, 58° y el rumbo que ya traía la cámara.
5. **Pruébalo:**
   - corre `./scripts/dev.sh`, abre `http://localhost:3000/#3d` y acércate;
   - en la pestaña Red de DevTools, el `.glb`, `GLTFLoader` y el decodificador de Meshopt no aparecen hasta que te acercas;
   - toca su marcador desde lejos: la cámara vuela a su encuadre, la maqueta sale aunque no te hayas acercado, el resto de la ciudad se atenúa y la tarjeta trae el crédito. Con la ✕ o tocando fuera, todo vuelve.

Elegir un edificio sin maqueta (#334) también vuela: su huella se resalta con un contorno. Los demás puntos (plazas, callejones, miradores, puestos, el teleférico) vuelan a 300 m y 58° con el rumbo de ahora y abren su tarjeta al llegar, sin atenuar nada (#293); con «reducir movimiento», saltan. Como con un edificio, la vista se corre para que la tarjeta no los tape, y con la ✕ o tocando fuera vuelve. Las fotos flotantes abren su visor como siempre. En Explorar la cámara sigue al avatar y no vuela.

Notas:
- Sin Git LFS mientras cada modelo respete el tope.
- La Catedral de prueba es un bloque con dos torres y una cúpula del tamaño de sus huellas. Sus alturas van a ojo (`PROTO:`), la genera `scripts/gen-monumento-prueba.mjs` y la reemplaza #228.
- Las maquetas de #335–#342 y #349–#352 las genera `scripts/gen-maquetas.mjs` a partir de sus huellas (`PROTO:` alturas y formas a ojo, sin compresión). Cada una se puede reemplazar por un modelo hecho a mano con el mismo `id` y nombre de archivo.
- `PROTO:` de noche el modelo no recibe el alumbrado de las calles que pintan las huellas; lo ilumina la luz de luna de la escena.

## Mecánicas de juego (plan)

1. Recorrido animado de cámara (hecho en el mock).
2. Avatar en la escena, movido con teclado o pad táctil (hecho: `minero.glb` generado por `scripts/gen-avatar-glb.mjs`, `useAvatarControls`; sin animación de caminar hasta decidir motor).
3. Posición por GPS, con modo simulado para probar desde casa (hecho: `usePlayerPosition`, `?sim=1#3d` lo fuerza; tocar el mapa mueve al jugador a mano).
4. Descubrir lugares al entrar en un radio de 40 m y guardarlos en una colección local (hecho: `useCollection`, `localStorage` `zacatecas_collection_v1`).
   - Mascota en la ciudad (#112): la tarjeta de abajo (`PetCard`) muestra su ánimo. «Sacar a pasear» abre los recorridos; «Salir» empieza el paseo como en la pestaña Mascota y entra a Explorar. La tarjeta lee la mascota sin correr el reloj de `usePet`, así la pestaña Mascota sigue avisando qué encontró en cada parada.
   - «Arma tu paseo» (#167): el botón de la tarjeta y la primera tarjeta de Planes abren `PlanBuilderSheet`, que pide el plan a `POST /api/py/agent/plan` (cliente en `src/data/agentPlan.ts`, 8 s). Parte de la posición del jugador si está en Explorar; si no, de la Plaza de Armas, y lo dice. «Otra opción» vuelve a pedir con esa parada en `avoid`; si el agente mueve otras, también evita lo nuevo (hasta 4 intentos) y se queda con el plan que conserva más, y lo que no cupo se dice. «Ver en la ciudad» lo pasa al plan en el mapa (#168) con los puestos como paradas fuera del catálogo (`MapPlan.places`, que también se guardan para retomar). «Empezar» saca a pasear a la mascota con los lugares del plan (los puestos no se visitan). Sin API: aviso y «Reintentar»; nunca un plan armado en el front. Pruebas: `scripts/test-167-arma-tu-paseo.mjs`; capturas `docs/design/ciudad-3d/paseo-167-*.jpg`.
5. Retos e insignias servidos desde FastAPI.
   - Vida de calle (hecho, #40): `streetLifeLayer` pinta en rosa mexicano puestos, artesanos y la callejoneada desde `GET /api/py/street-life`. Sin `placeId`, así que en Explorar no se ponen en gris ni cuentan para la colección.
   - Puntos del centro (hecho, #295): `centroPointsLayer` pinta el catálogo de `src/data/centroPoints.ts`. Todo `ScenePoi` con `tier` se dibuja por nivel (`poiTiers.ts`, `poiMarkers.ts`): nivel 1 pin con icono y nombre siempre, nivel 2 punto con nombre al acercarse, nivel 3 punto chico solo de cerca; los que se enciman se agrupan en el de más nivel (+N).
   - Clases menores (#312): con `pointKind` el punto es puesto (cuadro verde, la vida de calle), referencia (rombo, sin nombre) o secreto (un «?» que solo sale a menos de 40 m del avatar).
   - Filtros por intención (#296): Comer, Museos, Miradores, Templos y Hoy (`src/scene3d/intentFilters.ts`). Un filtro deja sus lugares como imprescindibles, atenúa lo demás y encuadra con `fitView` del motor; en celular, si no caben todos, deja fuera los más alejados y la tarjeta dice «N de M en vista». «Hoy» usa los eventos que la app pide al arrancar (`backendEvents()`); sin API no sale.
   - Menos letreros (#309): máximo 5 nombres en celular, 8 en tableta y 12 en escritorio (`labelBudget` en `poiTiers.ts`). En celular sale una sola tarjeta de foto y las demás se cuentan en el chip «N fotos cerca» (`onNearbyPhotos`), que abre el visor. Los avisos (temporada, misión, ciudad estilizada) son chips del borde inferior que no vuelven tras verlos (`NoticeChips`, `zacatecas_seen_notices_v1`).
6. Desde la tarjeta de un lugar, abrir el chat RAG con ese lugar como contexto.

Detalle y orden en las épicas de GitHub: #7 (Ciudad 3D), #8 (modo juego) y #9 (contenido enchufable).

## Teleférico simulado (#263 / #264, demo)
`cableCabins.ts` usa los cables locales y `cabinConfig` de `CableCarLayer`, validados desde
`public/data/teleferico.json`. `SceneEngine.getCableCabinState?()` devuelve estado
(`unavailable`, `closed`, `running`, `reduced`), `riding` y `heightM` (null si no es válida).
`rideCableCabin?(boolean)` entra/sale de la cámara bajo el piso; salir restaura la cámara anterior.
La altura es piso menos DEM en las mismas coordenadas métricas; no es una medición en vivo.
`stop`, otros modos, cierre de horario y movimiento reducido cancelan el seguimiento.
En desarrollo `?hora=12` / `?hora=20` fuerzan horario e iluminación; producción ignora la hora numérica.
Las cabinas llevan `_mock: true`; la UI informa de la simulación y del horario pendiente de confirmar.

**La línea real (28 dic 2026).** El cable cruza la ciudad de un solo tramo: no hay postes en medio. Los dos
apoyos que existen (P1 y P2) son mástiles de tubo pegados a las estaciones, según el reportaje de
remontees-mecaniques.net y las fotos de POMA; la capa rechaza un mástil a más de 40 m de su estación. Las piezas
(`cableCarModel.ts`) copian esas fotos: lomos de madera y vidrio ahumado, cabinas rojas y, en La Bufa, el edificio
de cantera de 1979 y el cobertizo verde. Son `PROTO:` a ojo: medidas, distancia exacta de los mástiles y curva del
cable. La maqueta oculta las huellas de `stations[].buildingIds`.

## maqueta-v1 (#276)
Primera versión etiquetada de la ciudad 3D estilizada (motor three.js). El tag `maqueta-v1` y la release los crea el dueño sobre `main`.

**Qué trae**
- Hora del día sin interruptor (#128, PR #149), alumbrado de calles principales y luz tenue en las demás (#136, #268; PR #141, #269) y cielo estrellado con constelaciones (#197, PR #198).
- Clima: nublado, lluvia y muy soleado (#201, #252; PR #238, #254). Vegetación típica y jardines (#231, #253; PR #239, #255).
- Tren de maqueta: vías reales, tren de carga al azar, trenecito de La Encantada y «Seguir al tren» (#243; PR #249, #250, #251, #256, #257).
- Teleférico Grillo ↔ Bufa con cabinas, horario y vista por el piso de cristal (#259, #275; PR #265, #285, #288, #289, #290).
- Fotos de lugares con autor y licencia (#232, PR #274) y alta de puestos con revisión (#173, PR #242, #281).
- Controles del mapa (#292, PR #306), menos letreros en celular (#309, PR #324) y la ciudad 2.2–2.9× más rápida (#325, PR #326).

Queda para `maqueta-v1.1`: puestos y carritos como modelos 3D (#235, sin PR al corte).

**Parámetros de prueba**

| Parámetro | Valores | Notas |
|---|---|---|
| `?hora=` | `dia`, `tarde`, `noche`; en desarrollo también `0`–`23` | Producción ignora la hora numérica. |
| `?clima=` | `soleado`, `nublado`, `lluvia` | |
| `?temporada=` | `muertos`, `feria`, `panamericana`, `ninguna` | |
| `?stats=1` | | fps, tiempo por cuadro (mediana y p95), draw calls, triángulos, pixel ratio. |
| `?tren=ya` | solo desarrollo | El tren sale a los 3 s. |
| `?cabina=<s>` | solo desarrollo | Adelanta el recorrido del teleférico. |
| `?dpr=`, `?vidrio=0` | | Fijan el pixel ratio o quitan el blur para aislar costos. |
| `?sinbienvenida` | | Salta la bienvenida (capturas). |

**Rendimiento medido**

Medido el 28 nov 2026 sobre `main` (a491c77) en una PC con NVIDIA RTX 2060 SUPER, Ryzen 7 2700 y Chrome 158 con ventana visible. «Móvil» es 375×812 táctil, DPR 2 y CPU 4× más lenta en DevTools: emula la CPU de un celular medio, pero no su GPU, así que conviene confirmarlo en un teléfono real. El monitor va a 60 Hz, por eso 60 es el techo. Son medianas de 15 lecturas de `?stats=1`, una por segundo, después de 20 s de carga; fps va como mediana / mínimo.

| Escenario | Config | fps | p95 cuadro | Draw calls | Triángulos | Pixel ratio |
|---|---|---|---|---|---|---|
| Día | escritorio | 60 / 60 | 16.8 ms | 282 | 783 k | 1 |
| Noche | escritorio | 60 / 60 | 16.8 ms | 289 | 805 k | 1 |
| Lluvia | escritorio | 60 / 36 | 16.8 ms | 294 | 815 k | 1 |
| Tren | escritorio | 60 / 60 | 16.8 ms | 60 | 99 k | 1 |
| Teleférico a bordo | escritorio | 60 / 60 | 16.8 ms | 341 | 781 k | 1 |
| Día | móvil | 60 / 60 | 16.8 ms | 161 | 564 k | 2 |
| Noche | móvil | 60 / 57 | 16.8 ms | 148 | 586 k | 1.5 (resolución adaptable) |
| Lluvia | móvil | 60 / 57 | 16.8 ms | 164 | 570 k | 2 |
| Tren | móvil | 60 / 58 | 16.8 ms | 57 | 86 k | 2 |
| Teleférico a bordo | móvil | 52 / 46 | 33.4 ms | 135 | 492 k | 2 |

Todos los escenarios pasan de 30 fps. El más pesado es ir a bordo del teleférico en móvil. En una corrida de noche en escritorio hubo un tirón aislado (7 fps, p95 de 617 ms) que no se repitió en otras dos corridas; conviene vigilarlo. Con el tren pasando hay pocos draw calls porque la cámara lo sigue de cerca.

**Capturas** (`design/ciudad-3d/maqueta-v1/`, 1440 px y 375 px)

| Escenario | URL | 1440 px | 375 px |
|---|---|---|---|
| Día | `?hora=12` | ![](design/ciudad-3d/maqueta-v1/dia-1440.jpg) | ![](design/ciudad-3d/maqueta-v1/dia-375.jpg) |
| Noche | `?hora=21` | ![](design/ciudad-3d/maqueta-v1/noche-1440.jpg) | ![](design/ciudad-3d/maqueta-v1/noche-375.jpg) |
| Lluvia | `?hora=12&clima=lluvia` | ![](design/ciudad-3d/maqueta-v1/lluvia-1440.jpg) | ![](design/ciudad-3d/maqueta-v1/lluvia-375.jpg) |
| Tren pasando | `?hora=12&tren=ya` y «Seguir al tren» | ![](design/ciudad-3d/maqueta-v1/tren-1440.jpg) | ![](design/ciudad-3d/maqueta-v1/tren-375.jpg) |
| A bordo del teleférico | `?hora=12&cabina=90`, Menú → Atracciones → Teleférico → Subir | ![](design/ciudad-3d/maqueta-v1/teleferico-1440.jpg) | ![](design/ciudad-3d/maqueta-v1/teleferico-375.jpg) |

**Límites conocidos**
- Sin la API Python no hay errores de JavaScript, pero la consola del navegador anota los 503 de `/api/py/*` (`health`, `photos` y `street-life` se reintentan hasta 5 veces; `auth/config`, `events` y `tours` una). Con la API levantada solo queda el 404 de `/favicon.ico`.
- En celular, siguiendo al tren, la tarjeta de la Línea A tapa casi todo el tren hasta que se cierra.
- En escritorio, la etiqueta «Teleférico · 645 m» se encima con la del Museo Rafael Coronel en la vista inicial.
- Los datos del teleférico, del tren y de los puestos son de maqueta (`_mock: true`); el horario del teleférico está por confirmar con la operadora.
