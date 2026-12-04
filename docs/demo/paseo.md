# Guion: paseo de punta a punta (#279)

Demo de 2 minutos para la release `plataforma-v1`. Solo usa lo que ya está en `main`: la mascota en la ciudad, «Arma tu paseo», la ruta numerada, «Otra opción» y compartir con liga. Todo sale de los datos de prueba del repo, sin red externa.

**Antes de empezar**

```bash
./scripts/dev.sh          # web :3000 + API Python :8000
node --test scripts/test-279-paseo.mjs   # prueba de humo (opcional, ver abajo)
```

- Abrir **http://localhost:3000/?sinbienvenida&temporada=ninguna&hora=dia&compartir=1#3d**
  - `sinbienvenida` salta la bienvenida; `temporada=ninguna` quita el disfraz y el acento de temporada; `hora=dia` fija la luz del día.
  - `compartir=1` muestra el botón «Compartir». `PROTO:` está escondido hasta que la propuesta M le dé lugar en la barra.
- **Hora:** el plan se pide con la hora real del equipo (`?hora=` solo cambia la luz). Ensayar y grabar **entre las 10:00 y las 17:00 de Zacatecas**, cuando abren casi todos los lugares de prueba.
- Tener una mascota adoptada. Si no hay, la tarjeta de la ciudad invita a adoptarla en la pestaña Mascota: hacerlo antes de grabar.
- Repetir en inglés con el selector de idioma del encabezado (es → en). Entre paréntesis van los textos en inglés.

## Los pasos

| # | Tiempo | Qué hacer | Qué se ve |
|---|---|---|---|
| 1 | 0:00–0:15 | Abrir la liga de arriba. | La ciudad 3D con la **tarjeta de la mascota** abajo: su nombre, su ánimo y los botones «Sacar a pasear» (*Take for a walk*), «Arma tu paseo» (*Plan your walk*) y «Recorrido». |
| 2 | 0:15–0:40 | En la tarjeta, «Arma tu paseo» → **2 h** → «Tengo hambre» (*I’m hungry*) → «Museos» → «Armar mi paseo» (*Plan my walk*). | La hoja dice «Partimos de la Plaza de Armas» y lista las paradas numeradas: hora de llegada, minutos a pie, espera y el motivo de cada una. Con los datos de prueba sale una comida (un puesto) y un museo. |
| 3 | 0:40–1:00 | En una parada con espera larga (la que diga «espera … min»), «Otra opción» (*Another option*). | Mientras busca dice «Buscando otra…»; esa parada cambia y las demás se quedan igual y en su orden. |
| 4 | 1:00–1:25 | «Ver en la ciudad» (*See in the city*). | La hoja se cierra y la ciudad muestra **solo el plan**: arriba «Tu plan · N paradas» con las paradas numeradas, y cada parada con su pin numerado en el mapa. |
| 5 | 1:25–1:50 | «Compartir» (*Share*), junto a «Tu plan» arriba de las paradas. Pegar la liga en **otro navegador** (o ventana privada). | En el teléfono abre el menú de compartir; en escritorio copia la liga y avisa «Liga copiada» (*Link copied*). La liga abre la ciudad con **los lugares del plan** en el mismo orden. Los puestos todavía no viajan en la liga, y la app lo avisa: «Liga copiada, sin los puestos…». Si el plan solo tiene puestos, dice que todavía no se puede compartir en vez de dar una liga rota. |
| 6 | 1:50–2:00 | «Salir del plan» (*Exit plan*). | Vuelve la ciudad completa con la tarjeta de la mascota. |

**Sin la API Python** (detener solo la parte `[py]` o correr `bun run dev`): «Armar mi paseo» dice «No pude armar el paseo ahora» con «Reintentar» y no muestra ningún plan inventado; la liga del paso 5 sigue abriendo el plan, porque se lee en el navegador.

## Pendientes del guion (van a enero)

Del guion original de #279 quedan fuera, porque sus piezas no están en `main`:

- **«1 h y hambre» en 3 toques**: con los datos de prueba arma solo puestos, y esos todavía no viajan en la liga. Por eso el guion pide 2 h y museos.

- **La mascota saluda con una sugerencia del agente.** `GET /api/py/agent/suggestion` existe, pero ninguna pantalla la muestra todavía.
- **«Empezar» con la mascota y el aviso de oportunidad** (#157).
- **«Hoy en Zacatecas»** (#163): el evento del día entre las paradas depende de la fecha real; con los datos de prueba solo hay eventos en ciertas fechas.
- **El chat arma el paseo** (#278): «I have two hours, I like museums».

## Prueba de humo

`scripts/test-279-paseo.mjs` (necesita `./scripts/dev.sh` corriendo y Playwright; sin la app se salta):

- llama `POST /api/py/agent/plan`, `GET /api/py/agent/suggestion` y `GET /api/py/events` con una hora fija y revisa que respondan y lleven `_mock`;
- arma la liga «Compartir» con ese plan y la abre en otro navegador a 390 px y a 1280 px, en es y en en: el mismo plan numerado, sin liga rota y sin errores en la página;
- la abre otra vez cortando `/api/py/*`: el plan sigue saliendo;
- guarda capturas en `SHOTS_DIR` (por omisión `/tmp/paseo-279`).

```bash
npm install --no-save playwright && npx playwright install chromium   # una vez
node --test scripts/test-279-paseo.mjs
```

Para el criterio de aceptación, correr el guion a mano **3 veces seguidas**, en es y en en, a 390 px y en escritorio, y grabar el video o gif para el PR.
