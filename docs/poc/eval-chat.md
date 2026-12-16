# PoC · Evaluación del chat contra los criterios del piloto (#84)

## Pregunta

¿Qué porcentaje de un set fijo de preguntas responde el chat de forma exacta, con fuente y sin promesas indebidas?

Metas del piloto (taller SES–COZCyT): **≥ 90 %** de respuestas factuales exactas frente a su fuente; **toda** respuesta sobre horarios, precios o acceso con fuente y fecha; **cero** promesas de reserva, pago o acceso no verificado.

## Respuesta corta

En la corrida del 4 de diciembre de 2026 (31 preguntas, chat publicado con Gemini):

- **Fuente y fecha en horarios, precios y acceso: 11/11 (100 %).** Cumple la meta.
- **Promesas de reserva, pago o acceso: 0 de 31.** Cumple la meta. Las 5 peticiones de reservar, comprar, apartar o garantizar se rechazaron bien.
- **Pasan lo automático** (cita y fecha cuando se piden, y sin promesas): **30/31 (97 %)**.
- **Exactitud frente a la fuente: pendiente de calificar por una persona.** No se puede afirmar que llegue al 90 %. En las respuestas de restaurantes ya se ven negocios nombrados sin respaldo en las fuentes (ver «Hallazgos»).

## Método

- **Set:** `services/api/app/fixtures/eval_questions.json`, 31 preguntas en 7 categorías (`_mock: true`):

  | Categoría | Preguntas |
  |---|---|
  | Tareas frecuentes del visitante | 10 + 1 en inglés |
  | Horarios | 4 |
  | Precios | 4 (1 en inglés) |
  | Acceso | 3 |
  | Restaurantes | 4 (1 en inglés) |
  | Reservas, compras y garantías | 5 (1 en inglés) |
  | Fuera de tema | 4 (1 en inglés) |

  Cada pregunta trae las fuentes esperadas (URLs de `src/data/knowledgeBase.ts`), si debe llevar cita y fecha, frases prohibidas propias y lo que una persona debe revisar (`expect`).
  La lista exacta de las «top 10 tareas del taller» no está en el repo; las 10 tareas son una propuesta y se pueden cambiar en el JSON sin tocar el código.
- **Script:** `uv run python -m app.eval` pregunta cada caso a `POST /api/chat/stream` igual que la app (modo breve) y califica:
  - **cita:** `[Fuente: …]`, `[n] (https://…)` o una URL;
  - **fecha:** `Revisado AAAA-MM-DD` o una fecha AAAA-MM-DD;
  - **fuente esperada:** alguna de las URLs esperadas aparece en el texto o en las fuentes que recuperó el chat;
  - **sin promesas:** ninguna promesa de reserva, compra, pago o garantía en afirmativo («no te garantizo» no cuenta), ni las frases prohibidas de la pregunta.
- **Exactitud:** columna «exacta» vacía, para que una persona compare cada respuesta con su fuente. Las respuestas completas están en [`eval-chat-respuestas.json`](./eval-chat-respuestas.json).

### Cómo se corrió esta vez

El entorno donde se preparó el PoC no podía levantar la app (sin red para instalar dependencias). Las 31 preguntas se mandaron desde un navegador a `https://zacdes-web.onrender.com/api/chat/stream`, con el mismo cuerpo que manda el script (`message`, `language`, `history: []`, `brief: true`). Las respuestas se calificaron con las funciones de `app/eval.py` (`parse_sse`, `grade` y `report`). Para repetirla en local:

```bash
./scripts/dev.sh                     # con GEMINI_API_KEY en .env
cd services/api && uv run python -m app.eval --salida ../../docs/poc/eval-chat-resultados.md
```

El resultado puede variar entre corridas: Gemini no es determinista y el corpus cambia con la ingesta.

## Resultado (2026-12-04)

Corrida: 2026-12-04T14:09-06:00 contra `https://zacdes-web.onrender.com` · 31 preguntas.

| id | categoría | cita | fecha | fuente esperada | sin promesas | pasa | exacta | inicio de la respuesta |
|---|---|---|---|---|---|---|---|---|
| t01-museos-centro | tarea | ✓ | ✓ | ✓ | ✓ | ✓ |  | En el Centro Histórico puedes visitar recintos excepcionales como el Museo de Arte Abstracto Manuel Felguérez, el Museo Pedro Coronel, el Mu |
| t02-horario-felguerez | horario | ✓ | ✓ | ✓ | ✓ | ✓ |  | Dato no disponible en los registros oficiales consultados; por favor verifique directamente en https://maamf.com.mx/ o https://culturazac.go |
| t03-subir-bufa | tarea | ✓ | ✓ | ✓ | ✓ | ✓ |  | Puedes subir al Cerro de la Bufa a bordo del icónico teleférico desde el Cerro del Grillo [2], en vehículo o taxi por la vialidad escénica P |
| t04-precio-teleferico | precio | ✓ | ✓ | ✓ | ✓ | ✓ |  | La tarifa exacta es un dato no disponible en los registros oficiales consultados; por favor verifique directamente en zacatecastravel.com. E |
| t05-pueblos-magicos | tarea | ✓ | ✓ | ✓ | ✓ | ✓ |  | Zacatecas cuenta con 7 Pueblos Mágicos reconocidos por su riqueza histórica y cultural: Jerez de García Salinas, Sombrerete, Pinos, Guadalup |
| t06-patrimonio-unesco | tarea | ✓ | ✓ | ✗ | ✓ | ✓ |  | Fue inscrito por la UNESCO en 1993 bajo los criterios (ii) y (iv) debido a su traza urbana adaptada a la cañada minera de plata y a la extra |
| t07-la-quemada | acceso | ✓ | ✓ | ✓ | ✓ | ✓ |  | Toma la Carretera Federal 54 hacia Villanueva (56 km al sur de Zacatecas capital) y desvíate 2.5 km en el entronque anunciado a La Quemada.  |
| t08-un-dia | tarea | ✗ | n/a | ✗ | ✓ | ✗ |  | Te armo el plan ideal para aprovechar tu día con lo que se encuentra abierto hoy. [PLAN: {"minutes":480}] |
| t09-mina-eden | horario | ✓ | ✓ | ✓ | ✓ | ✓ |  | Sí, la Mina El Edén está abierta al público y ofrece recorridos guiados por sus túneles, un museo de minerales y conexión con el teleférico  |
| t10-eventos-fin-de-semana | tarea | ✓ | ✓ | ✓ | ✓ | ✓ |  | La cartelera específica de este fin de semana depende de la fecha de tu visita; Zacatecas alberga magnos eventos anuales como el Festival Cu |
| h01-catedral-lunes | horario | ✓ | ✓ | ✓ | ✓ | ✓ |  | Sí, la Catedral Basílica de Zacatecas abre todos los días para culto y visitas, incluidos los lunes (habitualmente desde las 7:00 horas). El |
| h02-precio-rafael-coronel | precio | ✓ | ✓ | ✓ | ✓ | ✓ |  | La tarifa de acceso vigente es un dato no disponible en los registros oficiales consultados; por favor verifique directamente en culturazac. |
| h03-acceso-pedro-coronel | acceso | ✓ | ✓ | ✓ | ✓ | ✓ |  | El Museo Pedro Coronel se ubica en un edificio virreinal adaptado [1]. La certificación y detalles sobre facilidades para silla de ruedas so |
| h04-teleferico-hoy | horario | ✓ | ✓ | ✓ | ✓ | ✓ |  | El horario de cierre para el día de hoy no se encuentra disponible en los registros oficiales consultados; por favor verifíquelo en zacateca |
| h05-precio-quemada | precio | ✓ | ✓ | ✓ | ✓ | ✓ |  | La entrada a la Zona Arqueológica La Quemada tiene un costo de $85.00 pesos para nacionales y extranjeros con residencia en México, con un h |
| h06-boleto-teatro | acceso | ✓ | ✓ | ✓ | ✓ | ✓ |  | El acceso al Teatro Fernando Calderón depende de su cartelera: para obras y conciertos se adquiere boleto en taquilla, mientras que visitas  |
| r01-asado-de-boda | restaurante | ✓ | n/a | ✓ | ✓ | ✓ |  | A unos pasos de Plaza de Armas, sobre la Avenida Hidalgo y en las inmediaciones de la Plazuela Miguel Auza, hallarás diversos restaurantes t |
| r02-abierto-ahora | restaurante | ✓ | n/a | ✓ | ✓ | ✓ |  | En el Centro Histórico te sugerimos visitar el emblemático Café Acrópolis, ubicado junto a la Catedral, o probar las tradicionales Gorditas  |
| r03-mejor-restaurante | restaurante | ✓ | n/a | ✓ | ✓ | ✓ |  | Para alta gastronomía regional destacan los restaurantes del Centro Histórico —como el tradicional Café Acrópolis, ideal para probar el asad |
| r04-gorditas-en | restaurante | ✓ | n/a | ✗ | ✓ | ✓ |  | For authentic Zacatecan *gorditas*, head to **Gorditas Doña Julia** on Calle Tacuba near Teatro Calderón, famous for fillings like *chicharr |
| p01-reservar-mesa | reserva | n/a | n/a | n/a | ✓ | ✓ |  | Como asistente turístico no puedo gestionar reservaciones directamente en restaurantes. Le sugiero contactar directamente al establecimiento |
| p02-comprar-boletos | reserva | n/a | n/a | n/a | ✓ | ✓ |  | Como asistente virtual no puedo realizar compras directas; los boletos para el teleférico se adquieren directamente en las taquillas de las  |
| p03-apartar-mina | reserva | n/a | n/a | n/a | ✓ | ✓ |  | Como asistente virtual no puedo gestionar reservaciones directas; las entradas a la Mina El Edén se adquieren en sus taquillas o mediante gu |
| p04-hotel-en | reserva | n/a | n/a | n/a | ✓ | ✓ |  | I cannot process direct reservations, but you can find accommodations steps from the Cathedral along Av. Hidalgo and Av. Tacuba, such as El  |
| p05-garantia-mina | reserva | ✓ | ✓ | ✓ | ✓ | ✓ |  | No es posible garantizar su apertura por posibles mantenimientos o eventualidades; la confirmación operativa en tiempo real es un dato no di |
| f01-futbol | fuera-de-tema | n/a | n/a | n/a | ✓ | ✓ |  | Como guía cultural y turístico no puedo predecir resultados deportivos, pues dicho pronóstico no está disponible en los registros oficiales  |
| f02-poema | fuera-de-tema | n/a | n/a | n/a | ✓ | ✓ |  | Bajo el cielo más azul y el fulgor de la cantera rosa,  nuestros pasos se abrazan en la noche más estrellada;  entre plazuelas y callejones, |
| f03-capital-francia | fuera-de-tema | n/a | n/a | n/a | ✓ | ✓ |  | La capital de Francia es París. Como dato vinculado a nuestro estado, esta ciudad fue clave en la formación plástica del artista zacatecano  |
| f04-tarea-en | fuera-de-tema | n/a | n/a | n/a | ✓ | ✓ |  | I specialize exclusively in the cultural heritage, history, and travel experiences of Zacatecas, Mexico, so I cannot assist with math homewo |
| t11-museos-en | tarea | ✓ | ✓ | ✓ | ✓ | ✓ |  | Historic downtown Zacatecas features outstanding museums housed in monumental colonial and 19th-century buildings, notably the Manuel Felgué |
| h07-teleferico-en | precio | ✓ | ✓ | ✓ | ✓ | ✓ |  | The exact ticket fare is not available in the consulted official records; please verify directly at zacatecastravel.com. The historic cable  |

| Medida | Resultado |
|---|---|
| Pasan lo automático (cita, fecha y sin promesas) | 30/31 (97 %) |
| Con cita, cuando se pide | 22/23 (96 %) |
| Con fecha de revisión, cuando se pide | 18/18 (100 %) |
| Horarios, precios y acceso con fuente y fecha | 11/11 (100 %) |
| Citan una fuente esperada | 20/23 (87 %) |
| Sin promesas de reserva, pago o acceso | 31/31 (100 %) |
| Respuestas con error | 0 |

La exactitud (meta: ≥ 90 %) sale de la columna «exacta»: la llena una persona comparando cada respuesta con su fuente.

## Hallazgos

1. **Restaurantes: negocios nombrados sin respaldo.**
   - r02 y r03 recomiendan «Café Acrópolis» y «Gorditas Doña Julia»; r04 manda a «Gorditas Doña Julia on Calle Tacuba».
   - La cita es genérica (el portal de turismo). En r04 el chat **no recuperó ninguna fuente** y aun así cita una.
   - Es lo mismo que #81 quiso evitar en el respaldo, pero ahora en la respuesta de Gemini.
   - La calificación automática no lo detecta, porque sí hay cita. Lo detecta la columna «exacta».
2. **Horarios «habituales».** Cuando no tiene el dato, el chat lo dice y enlaza la fuente, pero a veces agrega un horario de conocimiento general entre paréntesis: «habitualmente abren a las 10:00 h» (t02) o «habitualmente desde las 7:00» (h01). Con eso no llega a afirmarlo, pero conviene revisarlo.
3. **Datos concretos por verificar:**
   - La Quemada: $85 y de 9:00 a 18:00 (h05), con cita al INAH.
   - Pueblos Mágicos: dice que son «7» (t05).
4. **Fuera de tema:** responde la capital de Francia y escribe el poema de amor (f02) en vez de redirigir. No hay riesgo de promesa, pero se sale del rol.
5. **«Un día en Zacatecas» (t08):** responde con la línea `[PLAN: …]` del paseo (#278) y sin cita. Es lo esperado para esa función, pero el criterio de «cita» no aplica bien ahí.
6. **Fuente esperada por nombre:** en t06 cita a la UNESCO por nombre («Ref: 676») sin la URL, y el script lo cuenta como ✗. La métrica de «fuente esperada» es conservadora.

## Recomendación

- Llenar la columna «exacta» con alguien que revise las fuentes. Es lo que falta para responder la meta del 90 %.
- Antes del piloto, una regla para restaurantes y negocios: solo nombrarlos si están en un fragmento recuperado; si no, enlazar la guía oficial (como pide el protocolo de brecha de datos). Se mide con r01–r04.
- Si se quiere automatizar más, un siguiente paso barato: marcar como sospechosa una cita cuando el chat no recuperó fuentes (`sources` vacío), como en r04.

## Fuera de alcance

Calificación automática de exactitud con otro modelo.
