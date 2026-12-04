# Notas de la release `plataforma-v1` (#279)

Primera versión de Zac que un visitante puede **usar**, no solo ver: arma un paseo con la mascota, lo recorre en la ciudad 3D y lo comparte con una liga. Es un **demo**: todo funciona en local, con datos de prueba del repo y sin servicios externos. El guion de 2 minutos está en [`paseo.md`](./paseo.md).

Tag y release: los publica el dueño.

## Qué hace

- **Mascota en la ciudad** (#112): tarjeta con su ánimo, «Sacar a pasear», «Arma tu paseo» y «Recorrido».
- **«Arma tu paseo»** (#167): en 3 toques, el agente (`POST /api/py/agent/plan`) arma un paseo por tiempo, intereses, presupuesto, movilidad y hambre. Cada parada dice a qué hora llegas, cuánto caminas, cuánto esperas y por qué está ahí. «Otra opción» cambia una parada sin mover las demás.
- **Eventos en el plan** (#164): un evento vigente con lugar puede ser parada; si no tiene lugar, sale como nota.
- **Ruta numerada en la ciudad 3D** (#168): solo las paradas del plan, con su número en el mapa y en la lista de arriba.
- **Guardar y compartir** (#169): el último plan queda en el dispositivo (y en la cuenta, si hay sesión) y se ofrece al volver. «Compartir» da una liga `?plan=` que abre los lugares del plan en otro navegador, sin cuenta. Los puestos todavía no viajan en la liga: la app lo avisa y, si el plan solo tiene puestos, no da una liga rota.
- **Sin la API Python**, «Arma tu paseo» lo dice y ofrece «Reintentar»; no inventa un plan. La liga compartida sigue abriendo, porque se lee en el navegador.

## Qué es de prueba (`_mock`)

Todo lo que responde la API Python del paseo lleva `"_mock": true`: `agent/plan`, `agent/suggestion` y cada evento de `events`. Por debajo:

| Dato | De dónde sale | Qué es real y qué no |
|---|---|---|
| Lugares que puede proponer el agente | `fixtures/plan_places.json` | Nombre, horario, tarifa y fuente se copian de `src/data/places.ts`. Los intereses y la estancia por lugar son reglas del prototipo. |
| Puestos y comercios | `fixtures/vendors.json` | **Inventados** («Gorditas La Imaginaria»), sobre calles reales del centro. |
| Promociones | `fixtures/promotions.json` | Inventadas, ligadas a esos puestos. |
| Afluencia y espera | `fixtures/reports.json` · `crowd` | Patrones inventados; el agente los dice como «suele». |
| Recomendaciones de visitantes | `fixtures/reports.json` · `recommendations` y `visitors.json` | Visitantes y motivos inventados. |
| Eventos | `fixtures/events.json` | Temporadas, Panamericana 2026 y fiestas de pueblos, con fuente. Casi todos con fecha `provisional: true`. Lo cargado con `POST /events` vive en memoria y se pierde al reiniciar. |
| Caminata y estancia | Reglas del prototipo | Distancia directa × 1.3 a 70 m/min (60 con carriola, 50 en silla de ruedas). Estancia fija por tipo de parada. |
| Mascota, último plan, liga | El navegador (`localStorage` y la URL) | No hace falta cuenta; con sesión, el último plan también se guarda en ella. |

## Qué falta para datos reales

- **Horarios y tarifas** confirmados con cada lugar o con su fuente oficial, y una forma de mantenerlos al día. Hoy, el Teatro Calderón, el Cerro de la Bufa y el Teleférico quedan fuera del agente.
- **Puestos y promociones reales**: alta de comercios con su consentimiento (el flujo de alta de puestos, #173, es mock) y promociones cargadas por ellos.
- **Afluencia y espera** medidas o reportadas por visitantes reales (hoy son patrones inventados), y recomendaciones de personas reales.
- **Eventos** con fecha confirmada (quitar `provisional`) y guardados en una base de datos, no en memoria.
- **Caminata** con rutas por calle y pendientes, en vez de distancia directa (por eso la Bufa queda fuera).
- **Posición del visitante**: hoy el paseo parte de la Plaza de Armas si no hay ubicación. El GPS real (#60, #62) quedó fuera.

## Pendiente de esta versión (va a enero)

- La mascota saluda con la sugerencia del agente: `GET /api/py/agent/suggestion` existe, pero ninguna pantalla la muestra.
- «Empezar» con aviso de oportunidad cercana (#157), «Hoy en Zacatecas» (#163) y el chat que arma el paseo (#278).
- «Compartir» sigue detrás de `?compartir=1` hasta que la propuesta M le dé lugar en la barra.
- Los puestos del agente no viajan en la liga compartida (falta abrir el issue; el texto propuesto está en el PR de #279).
- El plan usa la hora real del equipo: `?hora=` solo cambia la luz de la ciudad.

## Cómo probarla

```bash
bun install && bun run lint && bun run build
cd services/api && uv run ruff check . && uv run ruff format --check . && uv run pytest && cd ../..
./scripts/dev.sh                          # y seguir docs/demo/paseo.md
node --test scripts/test-279-paseo.mjs    # prueba de humo, con la app corriendo
```
