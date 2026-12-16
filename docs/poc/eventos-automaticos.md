# PoC: eventos automáticos desde una fuente oficial (#162)

**Nivel:** PoC. **Fecha de la prueba:** 2026-12-04.

**Pregunta:** ¿se pueden cargar eventos solos desde una fuente oficial, sin publicar nada que nadie haya revisado?

**Respuesta corta:** sí, desde la Agenda Cultural del Instituto Zacatecano de Cultura (culturazac.gob.mx). El formato es fácil de leer. Lo que falla es la frecuencia: la agenda no se actualiza desde marzo de 2026. Hoy el script corre bien y no propone ningún evento, porque todos ya pasaron.

## Fuentes probadas

| Fuente | ¿Se puede leer sola? | Formato | Resultado |
|---|---|---|---|
| **culturazac.gob.mx**, Agenda Cultural del IZC | ✅ | API de WordPress con el calendario EventON (`/wp-json/wp/v2/ajde_events`) y un bloque schema.org `Event` en la página de cada evento | Hay 54 eventos con fecha y lugar. Los publicaron entre el 13 de enero y el 5 de marzo de 2026, y el último ocurrió el 11 de abril de 2026 |
| turismo.zacatecas.gob.mx, Secretaría de Turismo | ❌ para eventos | WordPress sin un tipo «evento». Tiene 2,462 boletines (`posts`) | Algunos boletines anuncian eventos, por ejemplo Carín León el 7 de noviembre o CAIN Road Race del 13 al 15 de noviembre. Pero la fecha solo aparece en el texto libre: habría que leerla con un modelo, y eso ya no es carga automática confiable |
| zacatecastravel.com/fiestas | ❌ | Una página fija con 17 fiestas al año, sin schema.org `Event` | La propia página dice que las fechas son aproximadas y cambian cada año. Sirve como referencia para las temporadas que ya existen, no para eventos con fecha |
| capitaldezacatecas.gob.mx | ⚠️ sin probar | — | El navegador no pudo abrir el sitio |

El volcado completo de la agenda está en [`eventos-culturazac-2026-12-04.json`](eventos-culturazac-2026-12-04.json), con el id, el título, la fecha de publicación, la última modificación, el inicio, el fin y el lugar de cada evento.

### Cómo viene un evento en culturazac

- **Lista:** `GET /wp-json/wp/v2/ajde_events?per_page=100&page=N` devuelve `id`, `link`, `title.rendered` (con entidades HTML como `&amp;`) y `modified`. Los campos `meta` vienen vacíos, así que la lista no trae fechas.
- **Detalle:** la página del evento (`link`) trae un bloque `<script type="application/ld+json">` con `"@type": "Event"`, `startDate`, `endDate` y `location[0].name` y `location[0].address.streetAddress`. Ejemplo real, el evento 89999:
  - `startDate: "2026-4-5T20:00-6:00"` (Alondra de la Parra, FCZ 2026)
  - `location: Plaza de Armas, Av. Hidalgo 701, Centro, 98000 Zacatecas`
- **Ojo:** EventON escribe la fecha sin ceros a la izquierda (`2026-4-5`), y eso no es ISO válido. El script la lee con su propia expresión regular.
- **Lugares más frecuentes:** Centro Estatal de las Artes (13), Plaza de Armas (12), Teatro Fernando Calderón (9), Museo Manuel Felguérez (5) y Cineteca (5). Todos están en la capital. Solo un evento no trae lugar: una capacitación por Zoom.

### Qué tan seguido cambia

Los 54 eventos se publicaron en febrero (42) y en marzo (12) de 2026. Casi todos son del Festival Cultural Zacatecas 2026 y de los talleres del Centro Estatal de las Artes. Después del 5 de marzo no hay nada nuevo. Conclusión: la agenda se llena en temporada de festival y luego se abandona. Un trabajo diario la encontraría vacía casi todo el año.

## Lo que se construyó

`services/api/app/ingest_events.py`:

```bash
cd services/api
uv run python -m app.ingest_events            # imprime los candidatos (JSON); no carga nada
uv run python -m app.ingest_events --todos    # incluye los que ya pasaron
ADMIN_TOKEN=… uv run python -m app.ingest_events --api http://localhost:8000   # los carga
```

Reglas:

1. **Nada se publica solo.** Todo lo que crea lleva `origin: "auto"` y `status: "pending"`, así que `events.active()` no lo muestra. Para publicarlo, una persona hace `PATCH /events/{id}` con `status: "published"`.
2. **Sin fuente no hay evento.** Si a un evento le falta la página de origen o una fecha legible, se salta y se reporta en stderr. Cada evento lleva `sourceUrl` (su página en culturazac), `reviewedAt` (la fecha de hoy) y `_mock: false`, porque el dato es real.
3. **No duplica.** El id es `culturazac-<id de WordPress>-<fecha>`. Si se corre dos veces, la API responde 409 y el evento no se duplica.
4. **Municipio:** el código postal 980xx o «Zacatecas, Zac» cuenta como la capital (`townId: null`). Un pueblo de `towns.json` que aparece seguido de «, Zac» se toma como ese pueblo. Si no hay forma de saberlo, se deja en la capital y `sourceNote` lo marca con `PROTO:` para que la persona que revise lo corrija.

`PROTO:` el nombre en inglés es una copia del español, `placeId` no se llena (el lugar va en `sourceNote`) y el trabajo programado en producción queda fuera.

**Corrida real (2026-12-04):** 54 eventos leídos, 54 ya pasados, 0 propuestos y 0 saltados. Los 54 tienen schema.org `Event` con fecha legible. Las pruebas usan una copia de dos de esos eventos (89999 y 88524) y casos de falla; están en `services/api/tests/test_ingest_events.py` y no usan red.

## Recomendación

- **Automático, pero pendiente:** culturazac sirve para la temporada del Festival Cultural (marzo y abril). Ahí aparecen decenas de eventos con fecha, hora y lugar verificables. Conviene correrlo a mano o cada semana entre febrero y abril, y revisar la cola de pendientes.
- **Nunca automático:** los boletines de turismo.zacatecas, que solo traen fechas en texto libre, y las fiestas de zacatecastravel, con fechas aproximadas. Esas siguen el camino manual que ya existe (`POST /events` y `fixtures/events.json`).
- **Filtrar antes de publicar:** la agenda mezcla conciertos con talleres, capacitaciones y convocatorias (por ejemplo «Capacitación vía zoom…» o «¿Quieres tener un concierto didáctico…?»). Eso no es para turistas. La revisión humana lo descarta; un filtro por categoría de EventON (`event_type`) podría ser el siguiente paso.
- **Siguiente fuente a probar:** capitaldezacatecas.gob.mx, desde una red que sí pueda abrir el sitio.
