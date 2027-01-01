# Contrato de API

Fuente de verdad entre backend (Claude Code) y frontend (Antigravity). Tipos en `src/types/index.ts`.

## GET /api/health
`{ status: "ok", hasApiKey: boolean, corpusChunks: number, lastGeminiError: { message: string, at: string } | null, time: string }`

`corpusChunks`: fragmentos del corpus cargados (0 = sin corpus, el chat no cita). `lastGeminiError`: último fallo de Gemini desde que arrancó el servidor (modelo y mensaje, sin la llave); `null` si no hubo.

## GET /api/places
`Place[]`
- `tier` (#294): 1 imprescindible, 2 vale la pena, 3 de barrio o de paso. PROTO: es criterio del prototipo; el dueño lo ajusta.
- `category`: `monument | temple | museum | plaza | viewpoint | market | alley | gastronomy | experience | archaeology | pueblo_magico`. Templo, plaza, mirador, mercado y callejón entraron con #294.
- `lat`/`lng`: desde #294, los lugares del centro que estaban a más de 50 m de su elemento en OpenStreetMap usan la ubicación de OSM.
- Catálogo del mapa del centro (`src/data/centroPoints.ts`, tipo `MapPoint`, #294): puntos sin ficha, como templos, plazas, callejones, mercados y museos del SIC. Cada uno trae `tier`, `category`, `lat`, `lng` y `source` (OpenStreetMap o la ficha del SIC), y `note` cuando hace falta aclarar el dato. `centroMapPoints()` les suma los lugares con ficha que caen en el terreno de la maqueta. No tiene endpoint.

## POST /api/chat/stream  (Server-Sent Events)
Body:
```json
{ "message": "string (requerido)", "history": [], "language": "es | en", "activeKnowledgeUrls": [], "brief": false, "placeName": "Museo Francisco Goitia" }
```
- `brief` (opcional, #158): con `true`, el modelo contesta en 2 o 3 líneas, sin encabezados y con la cita de su fuente. Con `false` o sin el campo, da la respuesta completa. El chat principal pregunta con `brief: true` y su enlace «Ampliar» repite la misma pregunta con `brief: false`. El respaldo sin Gemini también respeta el modo breve: muestra solo el mejor fragmento con su cita o, sin fragmentos, un lugar de ejemplo con la fuente por verificar.
  - El asistente del mapa también pregunta con `brief: true` y tiene su «Ampliar». La respuesta ampliada da más detalle de lo mismo, en unas 150 palabras; ya no agrega historia, leyendas ni consejos que no se pidieron.
- `language`: idioma de la app. Se contesta en el idioma de la **pregunta**; `language` decide solo si no se distingue, como con el nombre de un lugar («Mina El Edén»). Vale igual en el chat principal, en el asistente del mapa y en los botones, que mandan su pregunta en el idioma de la app.
- `placeName` (opcional): lugar abierto en el mapa, hasta 120 caracteres. Sin él, el servidor lo toma de la pregunta o, con «este museo», de la conversación. Con un lugar, `sources` solo trae fragmentos que lo nombran, y «¿qué puedo hacer aquí?» no se toma como un paseo.

Respuestas: `400` si falta `message`. Si no, flujo SSE de líneas `data: ...`:
- `{ "sources": [{ "n": 1, "title": "string", "url": "string", "fetchedAt": "YYYY-MM-DD" }] }` — opcional, llega antes del primer `chunk`. Son los fragmentos de la base de conocimientos (`services/kb`) que recibió el modelo; la respuesta cita como `[n]` los que usó, y el cliente lista solo esos. Solo llega si existe `services/kb/data/corpus.jsonl` (o `KB_CORPUS_PATH`) y hubo coincidencias entre las fuentes activas.
- `{ "chunk": "texto" }` — fragmentos de la respuesta, en orden
- `{ "error": "mensaje" }` — error durante la generación
- `[DONE]` — fin del flujo
- Citas en el texto (#83): `[Fuente: <nombre> · Revisado AAAA-MM-DD]`. La fecha es la `lastVerified` de la fuente en `src/data/knowledgeBase.ts`; si la fuente no está curada, es la fecha de la ingesta. En el respaldo con fragmentos la cita también lleva la URL: `[Fuente: <nombre> · Revisado AAAA-MM-DD · <url>]`.
- Paseos (#278): cuando el visitante pide armar un paseo («tengo una hora y hambre»), el texto es una frase corta, sin paradas, horarios, citas ni `[LUGARES: …]`, y termina con una sola línea de metadatos:
  `[PLAN: {"minutes":60,"hungry":true,"interests":["museos"],"budget":"$$"}]`
  - Son campos de `POST /api/py/agent/plan`: `minutes` (siempre, 15–480), y solo si se deducen `hungry`, `interests`, `budget` y `mobility`. `start`, `at` y `avoid` los pone el cliente.
  - `interests` usa el vocabulario de `PLAN_INTERESTS` en `src/server/planHints.ts`.
  - El cliente valida cada campo contra el contrato, descarta los que no pasen, llama al agente y quita la línea del texto visible.
  - Sin Gemini (sin llave, ocupado o con fallo antes del primer texto), el respaldo deduce la línea por reglas (`deducePlan`) y no manda `sources`. Si Gemini falla a medio texto, el flujo cierra con la línea deducida. El respaldo ya no escribe «Itinerario Sugerido».
  - **Orden de merge:** el cliente debe quitar la línea del texto visible antes o junto con este cambio; si no, se ve cruda.
  - PROTO: sin duración en el mensaje, `minutes` es 120; con un día o más (fin de semana, «3 días»), 480 y el paseo es para hoy. La deducción del respaldo es por expresiones regulares en es/en.

## Python (`/api/py/*` → FastAPI :8000)
Express reenvía `/api/py/<ruta>` a `PY_API_URL/<ruta>`. Si Python no responde: `503 { "error": "python api offline" }`. Respuestas mock incluyen `"_mock": true`.

Arranque: `bun run dev:py` (o `./scripts/dev.sh` para web + Python).

### GET /api/py/health
`{ "status": "ok" }`

### GET /api/py/challenges  · mock · dueño: Claude Code (#21)
Retos e insignias para el modo juego. Datos en `services/api/app/fixtures/challenges.json`.
```json
{
  "_mock": true,
  "challenges": [
    {
      "id": "bajo-tierra",
      "title": { "es": "Bajo tierra", "en": "Underground" },
      "placeIds": ["mina-el-eden"],
      "badge": { "id": "minero-de-plata", "name": { "es": "Minero de Plata", "en": "Silver Miner" }, "icon": "pickaxe" }
    }
  ]
}
```
- `placeIds`: ids de `src/data/places.ts` (el test lo valida).
- `badge.icon`: nombre de ícono de lucide (`landmark`, `mountain`, `pickaxe`…).

### GET /api/py/tours · GET /api/py/tours/{id}  · mock · dueño: Claude Code (#27)
Recorridos 3D con el formato de `Tour` (`src/types/scene3d.ts`). Fixture en `services/api/app/fixtures/tours.json`; `/tours/{id}` responde 404 si no existe.
```json
[
  {
    "id": "centro-historico-express",
    "title": { "es": "Centro histórico en 2 minutos", "en": "Historic center in 2 minutes" },
    "_mock": true,
    "stops": [
      {
        "placeId": "cerro-de-la-bufa",
        "camera": { "lat": 22.77767, "lng": -102.56493, "altitude": 2610, "range": 900, "tilt": 65, "heading": 250 },
        "holdMillis": 2500,
        "caption": { "es": "…", "en": "…" }
      }
    ]
  }
]
```
`Map3DView` los pide con `loadTours()` (`src/data/tours3d.ts`) y, si Python no responde, usa `TOURS_3D`.

### GET /api/py/street-life?category=  · mock · dueño: Claude Code (#40)
Vida de calle para la ciudad 3D: puestos, artesanos y músicos **genéricos** (tipos de comercio típicos, no negocios reales), compatibles con `ScenePoi`. `category` opcional: `food | sweets | crafts | music | art`. Datos en `services/api/app/fixtures/street_life.json`.
```json
{
  "_mock": true,
  "spots": [
    {
      "id": "callejoneada-tamborazo",
      "kind": "vendor",
      "category": "music",
      "icon": "drum",
      "title": { "es": "Callejoneada con tamborazo", "en": "Callejoneada with tamborazo" },
      "cry": { "es": "Tambora, trompeta y jarrito de mezcal…", "en": "Drum, trumpet and a clay cup of mezcal…" },
      "when": { "es": "Suele salir de noche, más en fines de semana", "en": "Usually at night, mostly on weekends" },
      "nearPlaceId": "plaza-armas",
      "lat": 22.77605, "lng": -102.57265,
      "isMock": true
    }
  ]
}
```
- `cry`: el pregón del puesto; `when`: cuándo suele verse, nunca un horario exacto.
- `nearPlaceId`: id de `src/data/places.ts`; el test valida que exista y que el puesto quede a menos de ~150 m.
- Sin precios, nombres de comerciantes, contactos ni reseñas.

### GET /api/py/places/{placeId}/photos  · mock · dueño: Claude Code (#23)
Fotos curadas de Wikimedia Commons (`services/api/app/fixtures/photos.json`, #22). Lugar sin fotos → `photos: []`.
Opcional `?season=muertos` (id de `src/data/seasons.ts`, #75): las fotos con ese `season` van primero; las demás conservan el orden. Cada foto puede traer `season` (o `null`).
```json
{
  "placeId": "catedral-zacatecas",
  "source": "Wikimedia Commons",
  "_mock": true,
  "photos": [
    {
      "id": "catedral-zacatecas-1",
      "placeId": "catedral-zacatecas",
      "url": "https://upload.wikimedia.org/...",
      "author": "…",
      "license": "CC BY-SA 3.0",
      "sourceUrl": "https://commons.wikimedia.org/wiki/File:…",
      "caption": { "es": "Fachada principal de la Catedral", "en": "Main façade of the Cathedral" },
      "lat": 22.77543, "lng": -102.57242,
      "thumbUrl": "/photos/places/catedral-zacatecas-1.webp", "thumbWidth": 320, "thumbHeight": 214,
      "season": null
    }
  ]
}
```
- Cada foto trae `author`, `license` y `sourceUrl` (la página del archivo en Commons); un test de pytest falla si falta alguno. Solo licencias libres (`CC BY`, `CC BY-SA`, dominio público), verificadas en la página del archivo.
- `lat`/`lng`: dónde flota la tarjeta en la ciudad 3D (#232); hoy son las del lugar en `places.json`.
- `thumbUrl`: miniatura WebP de 320 px servida por la web desde `public/photos/places/` (bajada de Commons); `url` sigue siendo la imagen de Commons para la tarjeta del lugar.

### GET /api/py/photos  · mock · dueño: Claude Code (#232)
Todas las fotos publicadas, con el mismo formato de arriba, para las tarjetas flotantes de la ciudad 3D. Las propuestas pendientes nunca salen aquí ni en `/places/{placeId}/photos`.
```json
{ "source": "Wikimedia Commons", "_mock": true, "photos": [ { "id": "catedral-zacatecas-1", "placeId": "catedral-zacatecas", "lat": 22.77543, "lng": -102.57242, "…": "…" } ] }
```

### POST /api/py/photos/proposals  · mock · dueño: Claude Code (#232)
Un colaborador propone una foto por URL (no se suben archivos). PROTO: se guarda en memoria con `status: "pending"` y se pierde al reiniciar; no hay panel de moderación.
```json
{ "placeId": "catedral-zacatecas", "url": "https://…", "author": "…", "license": "CC BY-SA 4.0", "sourceUrl": "https://…", "comment": "opcional" }
```
Respuesta `201`:
```json
{ "id": "proposal-1a2b3c4d5e6f", "status": "pending", "_mock": true }
```
- `422` si falta `author`, `license` o `sourceUrl`, o si `url`/`sourceUrl` no son `https://`. `404` si `placeId` no está en `places.json`.

### GET /api/py/recommendations?lat=&lng=&visited=  · mock · dueño: Claude Code (#24)
Los 3 lugares no visitados más cercanos (haversine), compatibles con `ScenePoi`. `lat` y `lng` obligatorios; `visited` son ids separados por coma. Lugares en `services/api/app/fixtures/places.json` (generado desde `src/data/places.ts`).
```json
{
  "_mock": true,
  "recommendations": [
    {
      "id": "recommendation:teatro-calderon",
      "kind": "recommendation",
      "title": { "es": "Teatro Fernando Calderón", "en": "Fernando Calderón Theater" },
      "lat": 22.77512, "lng": -102.5734,
      "placeId": "teatro-calderon",
      "isMock": true,
      "reason": { "es": "A 90 m de ti", "en": "90 m from you" },
      "distanceMeters": 90
    }
  ]
}
```

### Cuentas y progreso · PoC · dueño: Claude Code (#53)
Supabase Auth (Google y correo/contraseña) y una tabla `user_progress` con RLS. Si faltan `SUPABASE_URL` y `SUPABASE_ANON_KEY` en `zacdes-api`, corre en **modo demo**: cuentas y progreso en memoria (se borran al reiniciar), sin Google, respuestas con `"_mock": true`. Configuración: `docs/CUENTAS.md`. Cliente en `src/components/account/`.

Errores: `{ "detail": "mensaje en español" }` con `400` (datos), `401` (sin sesión o credenciales malas), `413` (valor > 64 KB), `429` (demasiados intentos), `501` (Google sin configurar), `503` (Supabase no respondió).

| Método y ruta | Body | Respuesta |
|---|---|---|
| `GET /api/py/auth/config` | | `{ "mode": "supabase" \| "demo", "providers": ["google", "password"], "_mock": bool }` |
| `POST /api/py/auth/signup` | `{ email, password }` (8–72) | `{ "session": Session \| null, "needsConfirmation": bool }` |
| `POST /api/py/auth/login` | `{ email, password }` | `Session` |
| `POST /api/py/auth/refresh` | `{ refreshToken }` | `Session` (el refresh token anterior deja de servir) |
| `POST /api/py/auth/logout` | Bearer | `204` |
| `GET /api/py/auth/google?redirectTo=<url>` | | `{ "url": "https://<proyecto>.supabase.co/auth/v1/authorize?..." }`; al volver, los tokens llegan en el hash (`#access_token=…&refresh_token=…&expires_at=…`) |
| `GET /api/py/me` | Bearer | `AccountUser` |
| `GET /api/py/me/progress` | Bearer | `{ "pet", "visits", "collection", "plan", "updatedAt", "_mock" }` (claves sin guardar en `null`) |
| `PUT /api/py/me/progress/{pet\|visits\|collection\|plan}` | Bearer; el valor (objeto JSON) | el valor guardado |

```json
// Session
{ "accessToken": "…", "refreshToken": "…", "expiresAt": 1792656000, "_mock": false,
  "user": { "id": "uuid", "email": "ana@example.com", "name": "Ana", "avatarUrl": "https://…" } }
```
- Bearer = header `Authorization: Bearer <accessToken>`; Express lo reenvía tal cual.
- Los valores de progreso son opacos para el backend (los define `ProgressStore` del frontend). Si el valor guardado y el que llega traen `updatedAt` (ISO con zona) y el que llega es más viejo, se conserva el guardado y es el que se responde: gana el más reciente.

### GET /api/py/colaboradores?rol=  · mock · dueño: Claude Code (#115)
Personas del taller SES–COZCyT para la pestaña Equipo (#116). `rol` opcional: `diseno | codigo | contenido | datos` (otro valor → 422). Datos en `services/api/app/fixtures/collaborators.json`: **personas de ejemplo**, ninguna real.
```json
{
  "_mock": true,
  "collaborators": [
    {
      "id": "ana-ejemplo",
      "name": "Ana Ejemplo",
      "initials": "AE",
      "color": "#9A3412",
      "role": { "es": "Ciudad 3D", "en": "3D City" },
      "area": "diseno",
      "bio": { "es": "Diseña la ciudad 3D…", "en": "Designs the 3D city…" },
      "contributions": [{ "es": "3 propuestas", "en": "3 proposals" }],
      "socials": [{ "network": "instagram", "handle": "@ana.ejemplo", "url": "https://example.com/instagram/ana.ejemplo" }],
      "consent": true
    }
  ]
}
```
- Solo se devuelven personas con `consent: true`; quien no dio permiso nunca sale, con o sin filtro.
- `socials`: solo las redes que la persona eligió mostrar (puede ir vacía). `network`: `github | instagram | linkedin | x | web`.
- `color`: fondo del avatar de iniciales (hex). `contributions`: textos cortos para los chips del perfil.
- PROTO: las `url` de ejemplo van a `example.com`, porque un usuario inventado podría ser la cuenta de alguien real. Con la lista real serán las URLs de cada red.

### GET /api/py/towns?state= · GET /api/py/towns/{id}  · mock · dueño: Claude Code (#58)
Pueblos Mágicos de Zacatecas con la estructura común de `docs/design/pueblos-magicos-datos.md` (#57). Datos en `services/api/app/fixtures/towns.json`, tomados de las miniguías de Zacatecas Travel, el INAH y OpenStreetMap. Cada pueblo cita sus fuentes.

`GET /towns` devuelve las tarjetas del catálogo, del pueblo más cercano a la capital al más lejano. `state` es opcional; un estado sin pueblos devuelve una lista vacía.
```json
{
  "_mock": true,
  "towns": [
    {
      "id": "guadalupe",
      "state": "zacatecas",
      "name": { "es": "Guadalupe", "en": "Guadalupe" },
      "tagline": { "es": "Convento y arte virreinal", "en": "Convent and viceregal art" },
      "pilot": true,
      "center": { "lat": 22.7508, "lng": -102.5186 },
      "distanceKm": 7,
      "heroPhoto": null
    }
  ]
}
```

`GET /towns/{id}` devuelve la ficha completa; responde 404 si el pueblo no existe.
```json
{
  "_mock": true,
  "id": "guadalupe",
  "pilot": true,
  "howToGet": { "es": "7 km desde la capital…", "en": "7 km from the capital…", "sourceUrl": "https://zacatecastravel.com/…" },
  "timeNeeded": { "minutes": null, "note": { "es": "Por confirmar…", "en": "To be confirmed…" } },
  "circuit": [
    {
      "name": { "es": "Convento y Museo de Guadalupe", "en": "Convent and Museum of Guadalupe" },
      "note": { "es": "…", "en": "…" },
      "placeId": "guadalupe-pueblo-magico",
      "sourceUrl": "https://lugares.inah.gob.mx/…"
    }
  ],
  "food": [{ "es": "Asado de boda", "en": "Asado de boda" }],
  "accessibility": null,
  "patronalFeast": { "eventId": "feria-virgen-guadalupe", "name": { "es": "…", "en": "…" }, "when": { "es": "…", "en": "…" }, "sourceUrl": "https://…" },
  "returnTrip": { "es": "…", "en": "…", "sourceUrl": "https://…" },
  "outside": [{ "name": { "es": "Centro Platero", "en": "Silver Center" }, "note": { "es": "…", "en": "…" }, "sourceUrl": "https://…" }],
  "mainStreets": ["Colegio Militar", "1910"],
  "placeIds": ["guadalupe-pueblo-magico"],
  "radiusM": 500,
  "sources": [{ "label": "Miniguía Guadalupe, Zacatecas Travel", "url": "https://zacatecastravel.com/…" }]
}
```
- La ficha completa también trae los campos de la tarjeta: `name`, `tagline`, `center`, `distanceKm` y `heroPhoto`.
- `pilot: true` marca al pueblo piloto (Guadalupe), el que se recorre en el simulador (#180).
- Pueden ser `null`: `accessibility`, `patronalFeast`, `howToGet`, `returnTrip` y `timeNeeded.minutes`. Significa que no hay fuente o medición todavía, y la pantalla debe decir «por confirmar». Nunca se rellenan con un estimado.
- `circuit` va en el orden del recorrido a pie. Una parada sin `lat`/`lng` sale en la lista, pero no en el mapa.
- `outside`: lugares fuera del centro. Pueden traer `distanceKm`, `hours` y `placeId` cuando el lugar ya está en `src/data/places.ts` (en Villanueva, La Quemada).
- `patronalFeast.eventId` apuntará a `events.json` de #160. Hoy solo Guadalupe lo trae.
- `center`: de `places.ts` para los 4 pueblos que ya estaban; del nodo `place=town` de OSM para Villanueva, Teúl y Nochistlán.
- `heroPhoto`, cuando llegue, usa el formato de Wikimedia Commons de las fotos: `url`, `author`, `license`, `sourceUrl` y `caption`.

### GET /api/py/museums  · mock · dueño: Claude Code (#85)
Los museos de Zacatecas del directorio de datos abiertos del SIC (Secretaría de Cultura), tal como vienen: 67 al 2026-11-19. Copia en `services/api/app/fixtures/museums.json`, generada con `app/open_data.py`.
```json
{
  "_mock": true,
  "items": [
    {
      "id": "sic-museo-636",
      "name": "Museo Pedro Coronel",
      "theme": "Arte",
      "operator": "Instituto Zacatecano de Cultura Ramón López Velarde",
      "municipality": "Zacatecas",
      "locality": "Zacatecas",
      "street": "Plaza de Santo Domingo s/n",
      "neighborhood": "Centro",
      "postalCode": "98000",
      "phone": "492 922 80 21",
      "lat": 22.77622,
      "lng": -102.57375,
      "sicUrl": "http://sic.gob.mx/ficha.php?table=museo&table_id=636",
      "source": "https://sic.cultura.gob.mx/opendata/d/32_museo_directorio.csv",
      "license": "\"Directorio de museos\", publicado por el Sistema de Información Cultural/Secretaría de Cultura. Consultado en http://sic.cultura.gob.mx/datos.php?table=museo el 2026-11-19.",
      "retrievedAt": "2026-11-19"
    }
  ]
}
```
- Cada museo lleva `source` (el archivo de datos abiertos), `license` (el crédito que pide el SIC, con la fecha de consulta) y `retrievedAt`. Quien los muestre debe mostrar `license`.
- Pueden ser `null`: `theme`, `operator`, `neighborhood`, `postalCode`, `phone`, `lat` y `lng`. `theme` viene como lo escribe el SIC (`Historia`, `Arte`, `TND`…).
- Sin correo, redes ni páginas web: varios correos son personales (hotmail, gmail). `sicUrl` lleva a la ficha completa del SIC.
- Las zonas arqueológicas del INAH (4 en Zacatecas) se guardan en `services/api/app/fixtures/archaeology_sites.json`, con los mismos `source`, `license` (CC BY 4.0) y `retrievedAt`. Todavía no tienen endpoint, y el archivo del INAH no trae coordenadas.
- Regenerar (necesita red hacia sic.cultura.gob.mx y datos.inah.gob.mx): `cd services/api && uv run python -m app.open_data`. Con los CSV ya bajados: `--desde <carpeta>`. Si una fuente no se puede bajar o leer, lo dice, deja su fixture como estaba y sale con código 1.

### GET /api/py/vendors · GET /api/py/vendors/{id}  · mock · dueño: Claude Code (#171)
Puestos y comercios **inventados** del mundo de prueba del Centro Histórico (#170). Solo salen los publicados. Datos en `services/api/app/fixtures/vendors.json`; `/vendors/{id}` responde 404 si no existe o no está publicado.
```json
{
  "_mock": true,
  "vendors": [
    {
      "_mock": true,
      "id": "gorditas-la-imaginaria",
      "name": "Gorditas La Imaginaria",
      "kind": "food",
      "specialty": { "es": "Gorditas de horno y de comal", "en": "Oven and griddle gorditas" },
      "street": "Avenida Hidalgo",
      "lat": 22.7754, "lng": -102.5726,
      "hours": [{ "days": [0, 1, 2, 3, 4, 5, 6], "open": "08:00", "close": "15:00" }],
      "priceRange": "$",
      "photoUrl": null,
      "interests": ["hambre", "comer-rapido", "tradicional", "economico"],
      "status": "published"
    }
  ]
}
```
- `kind`: `food | sweets | coffee | drinks | crafts`. `days`: 0 = lunes … 6 = domingo. `priceRange` sin montos.
- `street`: calle con nombre de OpenStreetMap sobre la que está el punto.

### GET /api/py/nearby?lat=&lng=&radius=&at=&interests=  · mock · dueño: Claude Code (#171)
Puestos publicados y lugares del catálogo a menos de `radius` metros (10–2000; por omisión, 300), con sus señales a la hora `at`. Las reglas son las de `docs/design/señales-del-agente.md` (#166).
- `at`: ISO 8601, con año entre 2000 y 2100. Sin zona, se toma la de Zacatecas (-06:00); sin `at`, la hora actual. Un valor inválido responde 422.
- `interests`: opcional, separado por comas (`hambre,para-ninos`).
```json
{
  "_mock": true,
  "at": "2026-11-10T13:30:00-06:00",
  "items": [
    {
      "id": "gorditas-la-imaginaria",
      "kind": "vendor",
      "name": { "es": "Gorditas La Imaginaria", "en": "Gorditas La Imaginaria" },
      "lat": 22.7754, "lng": -102.5726,
      "distanceM": 81,
      "open": true,
      "crowd": "alta",
      "waitMin": 20,
      "signal": "pattern",
      "promotion": { "id": "promo-01", "title": { "es": "…", "en": "…" }, "end": "2026-11-30T15:00:00-06:00" },
      "recommendations": { "count": 4, "reasons": [{ "reason": "comer-rapido", "text": { "es": "Para comer rápido", "en": "For a quick bite" }, "count": 2 }] },
      "matches": ["hambre"],
      "reason": { "es": "A 81 m · a esta hora suele haber afluencia alta · espera estimada de 20 min · 4 visitantes lo recomiendan: para comer rápido · promoción vigente (dato del puesto) hasta el 30 nov", "en": "…" }
    }
  ]
}
```
- **Orden:** por distancia en tramos de 50 m. Dentro de cada tramo van primero los que coinciden con `interests` (`matches`) y luego los más recomendados.
- **`crowd` y `waitMin`:** salen de la franja horaria del lugar a la hora `at`. Si está cerrado (`open: false`) van en `null`. `open` es `null` para los lugares del catálogo, que aún no traen horario.
- **`signal: "pattern"`:** es lo que suele pasar a esa hora; el texto lo dice como «suele». La afluencia nunca se presenta como calidad.
- **`signal: "live"`:** hay un reporte de un visitante de los últimos 45 minutos (`POST /api/py/reports`, #174). Manda sobre el patrón y el texto dice «ahora hay…».
- **`promotion`:** solo dentro de su vigencia. Es información, no cupón.
- **`recommendations`:** solo las de los últimos 90 días, contadas por visitante. `reason` las menciona a partir de 3.

### POST /api/py/vendors · GET /api/py/vendors/pending · POST /api/py/vendors/{id}/approve  · mock · dueño: Claude Code (#172)
Alta de un puesto con revisión. Un puesto dado de alta queda **pendiente** y no aparece en `/vendors` ni en `/nearby` hasta que alguien lo aprueba (regla de #153).

`POST /vendors` es público y responde 201:
```json
{
  "name": "Tortas La Solicitud",
  "kind": "food",
  "specialty": "Tortas de lomo",
  "lat": 22.7752, "lng": -102.5727,
  "street": "Avenida Hidalgo",
  "hours": [{ "days": [0, 1, 2, 3, 4, 5, 6], "open": "09:00", "close": "18:00" }],
  "priceRange": "$",
  "promotion": { "title": "Torta y agua", "start": "2026-11-01T09:00:00-06:00", "end": "2026-11-30T18:00:00-06:00" },
  "contact": { "phone": "…", "email": "…" }
}
```
→ `{ "id": "alta-1-tortas-la-solicitud", "status": "pending", "message": { "es": "…", "en": "…" } }`
- El `id` sale del nombre y mide 80 caracteres o menos: un nombre que no cabe se recorta.
- `lat`/`lng` deben caer en el Centro Histórico (22.760–22.790, -102.590 a -102.560); si no, 422. `promotion` y `contact` son opcionales.
- `promotion.start` y `promotion.end` son fecha y hora ISO 8601, con año entre 2000 y 2100; sin zona se toma la de Zacatecas. Una fecha ilegible o fuera de esos años, o un `end` anterior a `start`, responde 422.
- **Revisión**, con `Authorization: Bearer <ADMIN_TOKEN>` (variable de entorno):
  - `GET /vendors/pending` → `{ "pending": [{ "vendor": Vendor, "promotion": …, "contact": …, "receivedAt": "…" }] }`.
  - `POST /vendors/{id}/approve` → el `Vendor` publicado. Desde ese momento sale en `/vendors` y en `/nearby`, con su promoción si la trae.
- Errores: sin token o con uno incorrecto, 401. Sin `ADMIN_TOKEN` configurado, 503. Si no hay solicitud pendiente con ese id, 404.
- El contacto solo se ve en la revisión: **nunca** sale en `/vendors` ni en `/nearby`.
- PROTO: las solicitudes viven en memoria y se pierden al reiniciar la API; pasan a la base de datos de las cuentas cuando exista.

### POST /api/py/agent/plan  · mock · dueño: Claude Code (#165)
El agente arma el paseo con **reglas simples, sin LLM**. Las reglas son las de `docs/design/señales-del-agente.md` (#166).
```json
{
  "start": { "lat": 22.7756, "lng": -102.5723 },
  "minutes": 60,
  "budget": "$$",
  "interests": ["museos"],
  "mobility": "a-pie",
  "hungry": true,
  "at": "2026-11-10T13:30:00-06:00",
  "avoid": ["gorditas-la-imaginaria"]
}
```
- Solo `start` y `minutes` (15–480) son obligatorios.
- `budget`: `$`, `$$` o `$$$`, como los puestos y los visitantes.
- `mobility`: `a-pie`, `carriola` o `silla-de-ruedas`.
- `at`: ISO 8601, con año entre 2000 y 2100. Sin zona, hora de Zacatecas; sin `at`, la hora actual. Un valor inválido responde 422.
- `avoid`: ids que el visitante no quiere («hay mucha espera, dame otra opción»). Con ellos se vuelve a pedir el plan.

→
```json
{
  "_mock": true,
  "at": "2026-11-10T13:30:00-06:00",
  "stops": [
    {
      "placeId": "gorditas-la-imaginaria",
      "kind": "vendor",
      "name": { "es": "Gorditas La Imaginaria", "en": "Gorditas La Imaginaria" },
      "lat": 22.776323, "lng": -102.572223,
      "reason": { "es": "Tienes hambre y es comida abierta · a 2 min a pie · a esta hora suele haber afluencia alta · espera estimada de 20 min · 4 visitantes lo recomiendan: para comer rápido · promoción vigente (dato del puesto) hasta el 30 nov", "en": "…" },
      "arriveAt": "2026-11-10T13:32:00-06:00",
      "stayMin": 15,
      "walkMin": 2,
      "waitMin": 20,
      "signal": "pattern",
      "source": "mundo-de-prueba"
    }
  ],
  "totalMin": 54,
  "notes": [{ "es": "Gorditas La Imaginaria: hay espera larga (unos 20 min). ¿Te propongo otra opción cerca? Toca «Otra opción» en esa parada.", "en": "…" }]
}
```
- **Candidatos:**
  - los puestos publicados del mundo de prueba (#170), más los aprobados (#172);
  - los lugares del catálogo con horario conocido, en `services/api/app/fixtures/plan_places.json`.
    - Su horario y su tarifa se transcriben de `src/data/places.ts`; un test falla si dejan de coincidir.
    - `source` es la página oficial de donde sale el horario. En los puestos dice `mundo-de-prueba`.
  - **los eventos publicados del día de `at` que dicen dónde son** (`placeId`, ver `/events`) (#164):
    - el de la capital siempre; el de un pueblo, solo si el paseo empieza en ese pueblo (más cerca de su centro que de Plaza de Armas), como en `/events`;
    - si su lugar está en `plan_places.json`, la parada es ese lugar con su horario y su estancia;
    - si solo está en `places.json`, PROTO: abre todo el día mientras dura el evento, la estancia es de 60 min y cuenta como `$`;
    - su `reason` empieza con «Hoy hay Carrera Panamericana» y, si es `provisional`, agrega «(fecha por confirmar)»; `source` es el `sourceUrl` del evento;
    - un evento sin `placeId`, no publicado o fuera de fecha nunca es parada.
- **Orden de las paradas:**
  1. **Reglas duras:** abierto desde que llega hasta que se va, cabe en el tiempo que queda, dentro del presupuesto y fuera de `avoid`.
  2. **Evento de hoy:** va antes que las demás paradas, aunque no coincida con `interests`. Con `hungry`, va después de la comida.
  3. **Interés:** con `hungry`, la primera parada es comida. Con `interests`, solo entran paradas que coinciden (y el evento de hoy).
     - Si no cabe ninguna comida, el plan sigue sin ella y lo dice en `notes`; los `interests` se siguen respetando.
  4. **Costo de tiempo:** caminata + espera + estancia. Gana la que deja más margen.
  5. **Desempates:** una recomendación que coincide con un interés, la distancia más corta, una promoción vigente.
- La afluencia no ordena nada: solo entra como espera (`waitMin`).
- Un puesto de cada tipo por plan: no salen dos cafés ni dos comidas.
- **`notes`:** espera larga (15 min o más) con la sugerencia de `avoid`, comida que no cupo, accesibilidad sin confirmar si `mobility` no es `a-pie`, y el tiempo libre que queda.
  - Con una fiesta o temporada de la capital ese día, la primera nota la dice sin cambiar el orden: «Es temporada de Día de Muertos: espera más gente en el centro.» En una temporada (`kind: season`) solo dice «Es temporada de lluvias.» (#164)
- Sin eventos ese día, el plan es igual que antes de #164 (prueba de regresión en `services/api/tests/test_agent_plan.py`).
- PROTO:
  - la caminata es la distancia directa × 1.3, a 70 m/min a pie (60 con carriola y 50 en silla de ruedas);
  - la estancia es fija por tipo de parada;
  - el presupuesto compara la tarifa de entrada: hasta $50 es `$`, hasta $150 es `$$`.

### GET /api/py/season-packages/active?at=  · mock · dueño: Claude Code (#212)
El paquete de temporada encendido en `at` (formato en `docs/TEMPORADAS.md`, esquema en `services/api/app/fixtures/temporadas/schema.json`). `at` es ISO 8601; sin zona, hora de Zacatecas; sin `at`, ahora. Fecha ilegible → 422.

```json
{ "at": "2026-12-20T21:00:00-06:00", "package": { "id": "navidad-2026", "starts": "2026-12-01", "ends": "2027-01-06", "priority": 10, "sky": { "forceNight": false }, "pieces": [ … ], "_mock": true } }
```
- `package` es `null` si no hay ninguno. Nunca hay dos: gana la menor `priority`.
- Encendido de las 00:00 de `starts` a las 00:00 del día siguiente a `ends`, en Zacatecas: `navidad-2026` da `null` desde `2027-01-07T00:00:00-06:00`.
- La ciudad 3D lo pide al abrir (1.2 s de espera). Sin respuesta útil lee la copia de `public/data/temporadas/<id>.json`, que una prueba mantiene idéntica a la de la API.

### GET /api/py/events?date=&town= · POST /api/py/events · PATCH /api/py/events/{id}  · mock · dueño: Claude Code (#160)
Temporadas, fiestas y eventos, **cargados a mano** por ahora. El modelo ya trae `origin` para cuando lleguen solos (#162). Absorbe las ediciones de la Panamericana (#137) y las fiestas patronales (#76).

`GET /events?date=2026-10-22` (sin `date`, hoy en Zacatecas) devuelve solo los eventos **publicados que caen ese día**:
```json
{
  "date": "2026-10-22",
  "town": null,
  "events": [
    {
      "id": "panamericana-2026",
      "kind": "event",
      "name": { "es": "Carrera Panamericana", "en": "Carrera Panamericana" },
      "start": "2026-10-22", "end": "2026-10-22",
      "yearly": false,
      "townId": null,
      "edition": 2026,
      "inZacatecas": true,
      "seasonId": "panamericana",
      "placeId": "catedral-zacatecas",
      "provisional": false,
      "sourceUrl": "https://www.zacatecas.gob.mx/…",
      "sourceNote": "Gobierno de Zacatecas, 21 de octubre de 2026: meta en Zacatecas, con el banderazo final frente a la Catedral Basílica, sobre la avenida Hidalgo",
      "reviewedAt": "2026-10-21",
      "origin": "manual",
      "status": "published",
      "_mock": true
    }
  ]
}
```
- `kind`: `season` (temporada base), `festival` (fiesta) o `event` (un día o una edición).
- **Fechas:**
  - `start` y `end` son inclusivas (AAAA-MM-DD).
  - Con `yearly: true` se repiten cada año en los mismos días, a partir del año de `start`. Pueden cruzar el año: Posadas y Navidad va del 16 dic al 6 ene.
- `town`:
  - sin él, salen los eventos de la capital y de todo el estado (`townId: null`);
  - con él, también los de ese pueblo (`towns.json`). La fiesta patronal de cada pueblo apunta aquí desde `patronalFeast.eventId`.
- **Orden:** evento, luego fiesta, luego temporada; gana el primero que coincide, como en `src/data/seasons.ts`. `seasonId` dice qué temporada del front viste la app.
- `placeId` (opcional): dónde es, con un id de `plan_places.json` o de `places.json`, solo si la fuente lo dice. Con él, el evento puede ser parada de `/agent/plan`; sin él, solo puede salir en sus `notes` (#164).
  - Lo tienen la Panamericana 2026 (banderazo frente a la Catedral) y la Feria de la Virgen de Guadalupe (Jardín Juárez, en Guadalupe). Los demás eventos no dicen dónde son.
- **Panamericana:** cada edición es un evento con su `edition`. Una edición con `inZacatecas: false` se guarda, pero nunca se activa.
- **Manual sobre automático:** si un evento `auto` cae el mismo día, en el mismo lugar (`townId`) y del mismo tipo (`kind`) que uno `manual`, solo sale el manual.
- **Fuentes:**
  - `provisional: true` hasta confirmar la fecha de ese año;
  - una fecha confirmada (`provisional: false`) exige `sourceUrl`; sin ella, 422;
  - `reviewedAt` es cuándo se revisó la fuente.

**Carga manual**, con `Authorization: Bearer <ADMIN_TOKEN>` (el mismo de #172):
- `POST /events` con los mismos campos, sin `id` si se quiere. Responde 201 con el evento.
  - Sin `id`, se arma con el nombre y la edición: `carrera-panamericana-2027`.
  - Por omisión: `origin: "manual"`, `status: "published"` y `_mock: false`.
  - Si el id ya existe, 409.
- `PATCH /events/{id}` cambia solo los campos que llegan y vuelve a validar el evento. Responde 404 si no existe y 422 si queda inválido.
- Errores de token: sin token o con uno incorrecto, 401. Sin `ADMIN_TOKEN` configurado, 503.
- PROTO: lo cargado vive en memoria encima de `services/api/app/fixtures/events.json` y se pierde al reiniciar la API.

### POST /api/py/visits/check  · mock · dueño: Claude Code (#448)
¿Se sella una parada al llegar? Por **ubicación**, con un **código opcional** del lugar. Es anónimo y no guarda nada: el registro de visitas vive en el dispositivo (`src/pet/visits.ts`). El cliente es `src/data/visitCheck.ts` (`sealStop`), que solo anota la visita si `sealed` es `true`.
```json
{ "placeId": "catedral-zacatecas", "lat": 22.77565, "lng": -102.57242, "accuracyM": 12, "code": "CANTERA-01" }
```
- `placeId` es un id de `places.json`. Hay que mandar `lat` y `lng` juntos, un `code` o los dos. No acepta otros campos.
- **Radio** (de `docs/design/mecanicas.md`):
  - 40 m en el centro;
  - 120 m en lugares grandes (Bufa, Acueducto, Mina El Edén, Teleférico);
  - 500 m fuera de la capital (a más de 3 km de Plaza de Armas).

→
```json
{ "placeId": "catedral-zacatecas", "sealed": true, "method": "ubicacion", "radiusM": 40, "distanceM": 25, "confirm": false, "code": "incorrecto", "_mock": true }
```
- **Sin código, la ubicación basta:**
  - dentro del radio y con `accuracyM` no peor que el radio → `sealed: true`, `method: "ubicacion"`;
  - dentro del radio pero con GPS impreciso → `sealed: false`, `confirm: true` (la app pregunta «¿Estás en …?»).
- **Con el código correcto** se sella aunque no haya ubicación o esté lejos (`method: "codigo"`).
- **Un código incorrecto no sella:**
  - `code: "incorrecto"`;
  - si la ubicación ya alcanzaba, la parada se sella por ubicación y el código se reporta mal;
  - el código de otro lugar tampoco sirve.
- El código no distingue mayúsculas ni espacios y se compara en tiempo constante.
- `404` si el lugar no existe y `422` si falta la ubicación y el código.
- PROTO: los códigos son de prueba (`fixtures/visit_codes.json`, `_mock`); no hay códigos impresos en los lugares.

### POST /api/py/reports  · mock · dueño: Claude Code (#174)
Un visitante reporta cuánta gente hay en un lugar o lo recomienda. Son dos señales distintas: se guardan y se muestran por separado, con las reglas de `docs/design/señales-del-agente.md` (#166).
```json
{ "placeId": "gorditas-la-imaginaria", "kind": "crowd", "value": "alta" }
```
→ 201
```json
{
  "_mock": true,
  "id": "reporte-1",
  "placeId": "gorditas-la-imaginaria",
  "kind": "crowd",
  "value": "alta",
  "at": "2026-11-10T09:00:00-06:00",
  "expiresAt": "2026-11-10T09:45:00-06:00"
}
```
- `placeId`: un lugar del catálogo (`places.json`) o un puesto publicado, de hasta 80 caracteres. Si no existe, 404.
- **`kind: "crowd"`:** `value` es `baja`, `media` o `alta`, obligatorio.
  - Vale **45 minutos**. En ese rato `/nearby` y `/agent/plan` lo usan en vez del patrón de la franja, con `signal: "live"`.
  - La espera sale de la afluencia reportada: 3, 10 o 20 minutos.
  - Si hay varios reportes vigentes, cuenta el de hora `at` más reciente; con la misma hora, el último en llegar. Un puesto cerrado sigue sin mostrar afluencia.
- **`kind: "recommend"`:** `value` es opcional y es un motivo corto: `comer-rapido`, `economico`, `para-ninos`, `tradicional`, `descanso`, `artesania` o `vista`.
  - Vale **90 días** y suma a `recommendations.count`. No lleva calificación ni estrellas.
  - Se menciona en el `reason` a partir de 3 recomendaciones.
- **Sin datos personales:** el reporte es anónimo. Cualquier otro campo (`name`, `email`…) responde 422.
- `at`: opcional, ISO 8601 con año entre 2000 y 2100; sin él, ahora. Sirve para el simulador (#175): un reporte no cuenta antes de su hora.
- Errores: `value` que no corresponde al `kind`, `kind` desconocido, o `at` ilegible o fuera de esos años → 422.
- PROTO:
  - los reportes viven en memoria (los 2000 más recientes) y se pierden al reiniciar la API;
  - como son anónimos, cada recomendación cuenta como un visitante distinto;
  - `at` lo pone quien llama. Con visitantes reales lo pondría el servidor.

### POST /api/py/feedback · GET /api/py/feedback  · mock · dueño: Claude Code (#98)
Botón «¿Algo está mal?» debajo de cada respuesta del chat: manda la respuesta a revisión humana.
```json
{
  "question": "¿A qué hora abre la Mina El Edén?",
  "answer": "Abre de 10:00 a 18:00 todos los días.",
  "sources": ["https://visitmexico.com/en/destino/2272/mina-el-eden"],
  "reason": "wrong-data",
  "comment": "El lunes estaba cerrada."
}
```
→ 201 `{ "_mock": true, "id": "fb-3f2a9c1d7e4b" }`
- `reason`: `wrong-data` (dato equivocado), `source-down` (fuente caída) u `other`. `comment` es opcional (hasta 1000 caracteres); `sources`, hasta 20.
- **Sin datos personales:** no acepta otros campos (ni nombre, ni correo, ni id de cuenta; 422). Con `Authorization: Bearer <sesión>` se guarda solo `accountId`, un hash anónimo y estable de la cuenta; una sesión vencida no bloquea, se guarda como anónimo.
- `GET /feedback` → `{ "_mock": true, "items": [{ "id", "question", "answer", "sources", "reason", "comment", "createdAt", "accountId" }] }`, del más nuevo al más viejo. `createdAt` en ISO 8601, hora de Zacatecas.
- PROTO: se guardan en un archivo JSON local (`FEEDBACK_PATH`, por defecto `services/api/.data/feedback.json`, ignorado por git); en Render se pierden en cada despliegue. La lista es abierta: sin panel ni permisos de moderación todavía.

### GET /api/py/agent/suggestion?lat=&lng=&at=&visited=&dismissed=&planStops=&lang=  · mock · dueño: Claude Code (#277)
Elige **una** sugerencia puntual para este momento y la dice en una línea, con **reglas simples y sin LLM**, para la tarjeta de la mascota (#112), el aviso de oportunidad cercana (#157) y el chat. Las frases siguen `docs/design/señales-del-agente.md` (#166).
- `lat`, `lng`: obligatorios (mismos límites que `/nearby`; fuera de rango o `NaN` → 422).
- `at`: opcional, ISO 8601 con año entre 2000 y 2100. Sin zona, hora de Zacatecas; sin él, ahora. Inválido → 422.
- `visited`, `dismissed`, `planStops`: opcionales, ids separados por coma. Nunca se sugiere un id presente en ninguna de las tres listas.
- `lang`: opcional (`es` o `en`, por omisión `es`; otro valor → 422). Se acepta en el query y la respuesta siempre trae `es` y `en` en `name`, `line` y `reason`.

```json
{
  "_mock": true,
  "suggestion": {
    "placeId": "gorditas-la-imaginaria",
    "kind": "vendor",
    "name": { "es": "Gorditas La Imaginaria", "en": "Gorditas La Imaginaria" },
    "lat": 22.776323, "lng": -102.572223,
    "line": { "es": "Gorditas La Imaginaria está a 81 m y tiene una promoción hasta el 30 nov (dato del puesto). A esta hora suele haber más gente.", "en": "Gorditas La Imaginaria is 81 m away and has a promotion until Nov 30 (vendor's info). It's usually busier at this time." },
    "reason": { "es": "A 81 m · a esta hora suele haber afluencia alta · espera estimada de 20 min · 4 visitantes lo recomiendan: para comer rápido · promoción vigente (dato del puesto) hasta el 30 nov", "en": "…" },
    "trigger": "promotion",
    "actions": ["ask", "add", "dismiss"],
    "source": "mundo-de-prueba",
    "signal": "pattern"
  }
}
```
- Sin eventos vigentes para la zona ni candidatos abiertos y no excluidos en 600 m, responde `200` con `{ "_mock": true, "suggestion": null }`.
- `lat`/`lng` son `null` cuando el evento no tiene sede publicada.
- **Prioridad:**
  1. `event-today`: un evento o fiesta publicada de hoy (`event` o `festival`, no temporadas base `season`) que no esté excluida: los de la capital (`townId: null`) cuentan a ≤ 3000 m de Plaza de Armas; los de un Pueblo Mágico, a ≤ 600 m de su centro. `kind: "event"`, `lat`/`lng` son `null` (sin distancias en metros), `signal: null`, `source`: `sourceUrl` del evento o `"calendario-de-eventos"` (`sourceNote` va solo en `reason`).
  2. `promotion` (en 600 m): un puesto abierto con promoción vigente que encaje con la hora (comida al mediodía o cena, café por la mañana o tarde, dulces por la tarde, bebidas por la noche, artesanías en horario diurno).
  3. `recommended` (en 600 m): un puesto o lugar abierto con 3 o más recomendaciones vigentes de visitantes.
  4. `nearby` (en 600 m): el puesto o lugar abierto no visitado más cercano.
- Nunca se sugiere un puesto o lugar del catálogo (`plan_places.json`) cerrado a la hora `at`.
- La afluencia nunca se presenta como prueba de calidad; cuando es alta solo advierte posible espera (`signal: "live"` si viene de un reporte de los últimos 45 min, `"pattern"` si es por franja horaria).
- PROTO: los eventos de la capital (`townId: null`) cuentan dentro de un radio fijo de 3000 m desde Plaza de Armas; los de un Pueblo Mágico, dentro de 600 m de su `center` en `towns.json`. Las franjas horarias por tipo de puesto son reglas fijas del prototipo.

## Propuestas pendientes
(Agrega aquí endpoints nuevos antes de implementarlos: método, ruta, body, respuesta, dueño.)
