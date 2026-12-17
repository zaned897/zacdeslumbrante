# Lluvia de ideas: la primera funcionalidad con sentido

> Nivel: **boceto** (#389). Material para una sesión de 45 minutos con el equipo. Nada aquí es código ni una decisión: las issues de construcción salen **después** de la sesión, con el «aprobado» del dueño.

## El problema en una línea

La ciudad 3D ya se ve bien (maquetas del centro y de La Bufa, paseo, «Hoy en Zacatecas»), pero quien la abre **no tiene un objetivo**: mira la maqueta y se va. Buscamos una primera funcionalidad que dé **juego, misión o identidad**, y una razón para volver.

## Lo que ya tenemos y abarata cualquier idea

| Pieza | Dónde | Sirve para |
|---|---|---|
| Bucle descubrir → coleccionar → insignia | `docs/design/mecanicas.md` (#16) | Las reglas de radio, colección e insignia ya están acordadas. |
| 8 retos con insignia | `services/api/app/fixtures/challenges.json` | Por ejemplo, «Corazón de cantera» (Catedral, Plaza de Armas, Teatro Calderón) y «Bajo tierra» (Mina El Edén). |
| Visitas por lugar y hallazgos legendarios | `src/pet/visits.ts` | Saber dónde estuvo la persona, sin cuenta. |
| Mascota con ánimo, recursos y rangos | `src/pet/` (#66, #112) | Río → cobre → oro → cantera → plata, más el meteorito legendario. |
| Premio por lugar con rareza | `src/data/placePrizes.ts` (#313) | Accesorios cosméticos: común, rara, legendaria. |
| «Arma tu paseo» y «Tu paseo» | #167, #279 | El agente arma un recorrido con horas, esperas y motivos. |
| «Hoy en Zacatecas» | #163 | Eventos de hoy con fuente. |
| Recorridos guiados en 3D | `src/data/tours3d.ts` | Centro express, Ruta de la plata, Callejoneada, Altares y catrinas. |
| 7 pueblos con datos | `services/api/app/fixtures/towns.json` | Guadalupe, Jerez, Villanueva, Pinos, Sombrerete, Teúl y Nochistlán. |
| Liga para compartir un plan | `src/data/planLink.ts` (#169) | Mandar un paseo sin cuentas. |

## Las ideas (10)

**Formato de cada idea:** qué hace la persona y por qué volvería, qué ya existe, tamaño y si cabe en **un mock de una semana**. Tamaños: **chico** (1–3 días), **mediano** (1 semana), **grande** (más de 1 semana o varias issues).

### 1. Acertijo del día ✏️ boceto
- **Qué hace:** cada día hay un acertijo sobre un lugar real. Se resuelve en casa, desde el chat o la tarjeta, y **se cobra en el lugar**: al llegar, la mascota da el premio.
- **Por qué volvería:** hay uno nuevo cada día (racha), y el acertijo lleva a la calle.
- **Ya existe:** #209 (mock listo), el banco de acertijos con fuente #224 (Arturo, en curso), visitas y premios por lugar.
- **Tamaño:** chico. **Cabe en una semana:** sí.
- **Issues:** #209, #224.

### 2. Misión del día en la calle ✏️ boceto
- **Qué hace:** la persona acepta una misión de 3 pasos, por ejemplo «Corazón de cantera»: Catedral → Plaza de Armas → Teatro Calderón. La sigue en la ciudad 3D con la ruta numerada y la cobra al terminar: insignia y recurso para la mascota.
- **Por qué volvería:** cada misión termina en una insignia visible y sugiere la siguiente cercana.
- **Ya existe:** los 8 retos de `challenges.json`, la ruta numerada (#168), «Tu paseo» e insignias.
- **Tamaño:** mediano. **Cabe en una semana:** sí, con 2 o 3 misiones de los retos existentes.
- **Issues:** #219, #220 (detenidas), #178 (que la insignia explique cómo se gana).

### 3. «Mi Zacatecas»: la maqueta se pinta con lo que visitas ✏️ boceto
- **Qué hace:** los lugares visitados se encienden en la maqueta (cantera iluminada, banderita, fecha) y los demás quedan en silueta. Un contador dice cuánto del centro llevas, por ejemplo «12 de 40».
- **Por qué volvería:** identidad: «es *mi* ciudad». Completar el mapa es una meta visible sin texto.
- **Ya existe:** `visits.ts`, las maquetas del centro y de La Bufa, la regla de silueta de `mecanicas.md` y el catálogo `places.ts`.
- **Tamaño:** mediano. **Cabe en una semana:** sí, si se limita al centro histórico.
- **Issues:** nueva (sale de #16).

### 4. Pasaporte de Pueblos Mágicos ✏️ boceto
- **Qué hace:** una libreta con un sello por pueblo y uno por los lugares clave de cada pueblo. El sello lleva la fecha y una frase con fuente.
- **Por qué volvería:** colección de viaje. Hay 7 pueblos en los datos y el reto «Pueblos Mágicos» ya pide Jerez, Sombrerete, Guadalupe y Pinos.
- **Ya existe:** `towns.json`, el reto «Viajero Mágico» y `docs/design/pueblos-magicos.md`.
- **Tamaño:** mediano. **Cabe en una semana:** sí como pantalla con sellos simulados; el sello real pide visitas fuera de la capital.
- **Issues:** #59 (detenida).

### 5. La mascota crece contigo
- **Qué hace:** cada paseo y cada lugar dan recursos. La mascota sube de rango (río → cobre → oro → cantera → plata) y cambia: camita, cascabel, collar, estela. Desde casa se la cuida con lo que ya se juntó.
- **Por qué volvería:** apego. La mascota «extraña» y celebra.
- **Ya existe:** casi todo (#66, #112, accesorios #63, disfraces por temporada #159). Falta el cuidado desde casa (#208) y que la mascota hable como compañero (#65).
- **Tamaño:** chico. **Cabe en una semana:** sí.
- **Issues:** #65, #208, #202 (reacciona al clima).

### 6. Tesoros del centro
- **Qué hace:** coleccionables al azar en el centro (común, rara, legendaria), con un reto para reclamarlos. Van a un álbum.
- **Por qué volvería:** sorpresa y rareza: «hoy salió una legendaria en El Cubo».
- **Ya existe:** premios por lugar con rareza (#313), el meteorito legendario (#74) y el diseño de rarezas pendiente (#222).
- **Tamaño:** grande: API, aparición en 3D y álbum. **Cabe en una semana:** solo el álbum con datos simulados.
- **Issues:** #221, #222, #223, #225 (todas detenidas).

### 7. Rutas temáticas que desbloquean una historia
- **Qué hace:** al terminar un recorrido (por ejemplo, Ruta de la plata) se desbloquea un capítulo con fuente: la historia de la plata, de la mina o de la batalla.
- **Por qué volvería:** narrativa por capítulos, uno por ruta.
- **Ya existe:** 4 recorridos 3D, la historia de los recursos con fuentes (#70) y las fichas de monumentos.
- **Tamaño:** chico a mediano. **Cabe en una semana:** sí, con una ruta y un capítulo.
- **Issues:** #179 (detenida).

### 8. Temporada viva: ir al evento da el premio
- **Qué hace:** durante una temporada o evento de «Hoy» (feria, Festival Cultural, Navidad), ir al lugar del evento da un premio que solo existe esa temporada: meteorito, disfraz o sello.
- **Por qué volvería:** urgencia sana. «Solo esta semana», atado a eventos reales con fuente.
- **Ya existe:** «Hoy en Zacatecas» (#163), temporadas (#160, #161), meteorito de temporada (#74) y disfraces (#159).
- **Tamaño:** chico. **Cabe en una semana:** sí.
- **Issues:** nueva (une #163 y #74).

### 9. Postales desde los miradores
- **Qué hace:** en un mirador real (La Bufa, el teleférico) la app arma una postal con la vista de la maqueta, la hora del día y la mascota. Se guarda en una colección y se puede compartir.
- **Por qué volvería:** colección visual y algo para presumir.
- **Ya existe:** el filtro «Miradores», la ciudad 3D con hora del día y la liga para compartir.
- **Tamaño:** mediano. **Cabe en una semana:** sí, sin compartir en redes, solo la colección.
- **Issues:** nueva.

### 10. Reto entre amigos
- **Qué hace:** compartir un paseo como reto: «haz mi ruta en menos de 2 h». La otra persona lo abre desde la liga y su avance se compara al terminar, sin cuentas y en el mismo dispositivo de cada quien.
- **Por qué volvería:** lo social; el reto lo trae alguien conocido.
- **Ya existe:** la liga del plan (#169) y los puestos en la liga (#380, por decidir).
- **Tamaño:** mediano a grande, porque comparar sin cuentas es delicado. **Cabe en una semana:** solo «abrir el reto y hacerlo», sin comparar.
- **Issues:** nueva.

### Resumen para votar

| # | Idea | Gancho | Tamaño | ¿1 semana? | Issues |
|---|---|---|---|---|---|
| 1 | Acertijo del día | Juego diario | Chico | Sí | #209, #224 |
| 2 | Misión del día | Misión | Mediano | Sí | #219, #220, #178 |
| 3 | «Mi Zacatecas» | Identidad | Mediano | Sí (centro) | nueva (#16) |
| 4 | Pasaporte de Pueblos Mágicos | Colección / viaje | Mediano | Pantalla sí | #59 |
| 5 | La mascota crece contigo | Apego | Chico | Sí | #65, #208, #202 |
| 6 | Tesoros del centro | Sorpresa / rareza | Grande | Solo álbum | #221–#225 |
| 7 | Rutas con historia | Narrativa | Chico–mediano | Sí (1 ruta) | #179 |
| 8 | Temporada viva | Urgencia | Chico | Sí | nueva (#163, #74) |
| 9 | Postales desde miradores | Colección visual | Mediano | Sí | nueva |
| 10 | Reto entre amigos | Social | Mediano–grande | Parcial | nueva (#169) |

## Bocetos de las 4 más prometedoras

Elegidas por **costo bajo + razón para volver**: dos chicas que ya tienen casi todo (1 y 8) y dos medianas que dan identidad o misión (2 y 3). Son **bocetos de baja fidelidad**: la propuesta visual de la elegida pasa después por `design-first`.

| 1 · Acertijo del día | 2 · Misión del día |
|---|---|
| ![Boceto: acertijo del día](boceto-1-acertijo.svg) | ![Boceto: misión del día](boceto-2-mision.svg) |
| **3 · «Mi Zacatecas»** | **8 · Temporada viva** |
| ![Boceto: Mi Zacatecas](boceto-3-mi-zacatecas.svg) | ![Boceto: temporada viva](boceto-8-temporada.svg) |

Los textos de los bocetos son de ejemplo. El acertijo no viene del banco real (#224); cuando se elija, cada acertijo cita su fuente.

## Agenda de la sesión (45 min)

| Min | Qué | Quién | Salida |
|---|---|---|---|
| 0–5 | El problema en una línea y la regla del juego: elegimos **1 o 2** ideas para un mock de una semana. | Dueño | Todos de acuerdo en el objetivo. |
| 5–20 | Repaso rápido de las 10 ideas, 1 min cada una; 5 min para sumar ideas nuevas al tablero. | Quien preparó (#389) | Lista final de ideas. |
| 20–25 | Preguntas de aclaración, sin debatir todavía. | Todos | — |
| 25–30 | **Votación:** 3 votos por persona; se pueden poner 2 en la misma idea. | Todos | Conteo. |
| 30–40 | Las 2 o 3 más votadas: ¿qué pide de verdad?, ¿qué se corta para que quepa en una semana?, ¿quién la toma? | Todos | 1 o 2 ideas elegidas, con su recorte. |
| 40–45 | Qué issues salen (propuesta visual, mock de datos, mock de pantalla) y quién las escribe. Anotar en la plantilla. | Dueño | Plantilla llena; las issues se escriben después con el «aprobado». |

**Reglas:** se critica la idea, no a la persona. Lo que no entra hoy queda en la lista y no se pierde. El dueño tiene la última palabra.

## Plantilla de resultados

Copiar en `docs/design/lluvia-de-ideas/sesion-AAAA-MM-DD.md` al terminar.

```markdown
# Sesión de lluvia de ideas · AAAA-MM-DD

- **Asistentes:**
- **Ideas nuevas que se sumaron:**

## Votos
| # | Idea | Votos |
|---|---|---|
|   |   |   |

## Elegidas
| Idea | Recorte para 1 semana | Quién | Issues que salen |
|---|---|---|---|
|   |   |   |   |

## Descartadas o para después
| Idea | Por qué |
|---|---|
|   |   |

## Pendientes
- [ ] Propuesta visual de la elegida (`design-first`)
- [ ] Issues con `status:ready` tras el «aprobado» del dueño
```
