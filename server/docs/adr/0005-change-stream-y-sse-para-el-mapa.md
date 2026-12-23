---
title: 0005 — Mapa en tiempo real con un change stream y SSE, no con polling
owner: curroga
sources:
  - services/cambiosPublicos.js
  - routes/calle.routes.js
  - server.js
  - tests/cambios.test.mjs
verified: pendiente (rama feat/mapa-tiempo-real)
status: current
---

# 0005. Mapa en tiempo real con un change stream y SSE, no con polling

- **Status:** accepted
- **Date:** 2026-12-21 (rama `feat/mapa-tiempo-real`)
- **Deciders:** curroga
- **Affects:** [calles](../features/calles/README.md) ([endpoint](../features/calles/disponibilidad.md#avisos-en-tiempo-real-get-apicallepublicocambios)), mapa público del cliente
- **Spec:** `odd/tasks/mapa-tiempo-real.md` (S2–S6)

## Context

- El mapa público debe actualizar sus marcadores sin recargar el navegador cuando cambian los datos, tanto por la API como por procesos externos que escriben directamente en MongoDB (`npm run simulate:dinamico`).
- La disponibilidad se calcula al leer ([ADR 0002](0002-ocupacion-calculada-al-leer.md), [ADR 0004](0004-avisos-como-eventos.md)); `GET /api/calle/publico` ya devuelve solo datos públicos.
- MongoDB ya es una réplica ([ADR 0001](0001-replica-set-y-transacciones.md)), requisito de los change streams.

## Decision

1. **Un change stream compartido por proceso** sobre la base de la API: `eventos` (insert y, al borrar una cuenta, delete) y `calles` (insert, update, replace, delete), con un `$match` y un `$project` que solo conserva `_id` (token de reanudación) y `operationType`. Se abre con el primer suscriptor y se cierra con el último; importar la app no abre nada.
2. **Server-Sent Events** en `GET /api/calle/publico/cambios`: un aviso sin datos (`event: cambio`, `data: {}`) y el cliente vuelve a pedir `GET /api/calle/publico`. Así el canal no puede filtrar más que el endpoint público.
3. **Agrupación** de como mucho un aviso por segundo y suscriptor; el último cambio del intervalo se envía al final (no se pierde).
4. **Errores:** si el stream falla, cada suscriptor recibe un `cambio` y el stream se reabre con espera de 1 s, doblando hasta 30 s, mientras queden suscriptores. Cuando el stream reabierto ya escucha, cada suscriptor recibe otro `cambio` (con la agrupación normal), porque lo escrito durante la espera no llega por el stream nuevo. Un suscriptor que llega con una reapertura pendiente no abre el stream antes: espera a esa reapertura y recibe su `cambio`. La cuenta de fallos vuelve a 0 solo cuando el stream reabierto aguanta 30 s sin fallar o entrega un cambio; un stream que falla justo tras cada reapertura sigue con la espera creciente.
5. **Límites:** 5 conexiones por IP y 500 en total (`429`).

## Alternatives considered

- **Polling del cliente** a `GET /api/calle/publico` cada pocos segundos: sencillo, pero cada cliente repite la consulta completa aunque nada cambie y el retraso depende del intervalo. Se mantiene solo como refresco lento (cada 60 s, en el cliente) porque los minutos y la caducidad cambian con el tiempo, sin escrituras.
- **Polling en el servidor** (consultar la última fecha de `eventos`): no detecta `update`/`delete` de calles sin campos nuevos y añade consultas periódicas aunque no haya nadie mirando.
- **Emitir desde las rutas de la API:** no ve las escrituras de procesos externos (S1).
- **WebSockets:** comunicación bidireccional que no hace falta; SSE funciona sobre HTTP normal, con reconexión automática del navegador (`retry: 5000`) y sin dependencias nuevas.

## Consequences

- **Good:** detecta cambios de cualquier proceso que escriba en la base; una sola consulta abierta en MongoDB por proceso, sin coste cuando no hay suscriptores; sin datos privados en el canal.
- **Bad:** cada suscriptor mantiene una conexión HTTP abierta (límites por IP y totales, latido cada 25 s para proxies). Un aviso puede llegar por cambios que no alteran el mapa (p. ej. aparcar en una calle sin cambiar su nivel): el cliente hace una lectura de más, acotada por la agrupación.
- **Bad:** con varios procesos de la API, cada uno abre su propio stream y aplica sus propios límites (no compartidos).
- **Follow-ups:** ~~límites detrás de un proxy~~ resuelto: los límites usan `req.ip` y `TRUST_PROXY` fija los proxies de confianza ([config.md](../operations/config.md)).
