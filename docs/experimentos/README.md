# Experimentos

Bitácora de lo que probamos para decidir algo: qué preguntamos, cómo íbamos a saber si funcionó, qué salió y qué decidimos. Sirve para no repetir pruebas y para cambiar de opción con datos, no de memoria.

## Cuándo abrir una ficha
- La tarea elige entre dos o más caminos y el dueño escoge uno «para probar».
- Una issue `poc` o `demo` responde una pregunta técnica o de uso.
- Un atajo `PROTO:` se toma sabiendo que quizá se cambie.

Si la tarea solo construye lo ya decidido, no hace falta ficha.

## Ciclo
1. **Antes de empezar** una issue `poc` o `demo`, revisa el índice: quizá ya se probó.
2. **Al decidir** probar algo, copia la plantilla en `NNN-tema.md` (número siguiente) y agrega su línea al índice con estado `en curso`.
3. **Al tener el resultado**, llena «Resultado» y «Decisión», cambia el estado en el índice y enlaza el PR o la issue que sigue.

## Plantilla
```markdown
# NNN · Título corto

- **Estado:** en curso | seguir | cambiar | descartado
- **Issue / PR:** #
- **Fecha:** AAAA-MM-DD · **Decide:** dueño

**Pregunta:** qué queremos saber, en una línea.
**Qué probamos:** la opción elegida y las que quedaron fuera.
**Cómo sabremos si funciona:** criterio medible (número, captura, conteo).
**Cuándo cambiar:** qué resultado nos haría pasar a otra opción.
**Resultado:** qué pasó, con evidencia (vacío mientras está en curso).
**Decisión:** seguir, cambiar o descartar, y por qué.
```

## Índice
| # | Experimento | Estado | Issue / PR |
|---|---|---|---|
| 001 | [Feria de Guadalupe en «Hoy»: dos llamadas a `/events`](001-guadalupe-hoy.md) | en curso | #163 |
