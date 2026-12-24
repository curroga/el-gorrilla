---
title: Calles — niveles de disponibilidad
owner: curroga
sources:
  - services/disponibilidad.js
  - tests/disponibilidad.test.mjs
  - models/Eventos.model.js
  - routes/calle.routes.js
  - tests/publico.test.mjs
  - services/cambiosPublicos.js
  - tests/cambios.test.mjs
verified: pendiente (rama feat/fase-1-avisos)
status: current
---

# Niveles de disponibilidad

El servidor calcula al leer cuánto sitio suele haber en una calle a partir de sus [eventos](../aparcamiento/data.md) (avisos de vecinos, [ADR 0004](../../adr/0004-avisos-como-eventos.md)). El cálculo está en `services/disponibilidad.js`: son funciones puras, sin acceso a la base de datos, y reciben los eventos ya leídos de **una** calle.

Origen: propuesta de producto §3 ([`docs/producto/propuesta.md` del cliente](../../../../client/docs/producto/propuesta.md)).

## Uso

```js
const { calcularDisponibilidad, CONFIG } = require("./services/disponibilidad")

const { disponibilidad, historico } = calcularDisponibilidad(eventos, new Date())
```

- `eventos`: objetos `{tipo, valor, usuario, fecha}` de la calle, en cualquier orden. `fecha` puede ser `Date`, texto ISO o milisegundos (tests `fecha formats (advisory R3-001)`). Se ignoran los eventos con fecha inválida o **futura** (posterior a `ahora`). `usuario` (ObjectId o texto, se compara como texto) es opcional y activa los [límites por usuario](#límites-por-usuario-s14).
- `ahora`: `Date` o milisegundos.
- `config` (opcional): sustituye solo las constantes que se pasen; el resto sale de `CONFIG`.
- `inicioVentanaEventos(ahora, config?)`: `ahora − semanasHistorico` semanas. Los eventos con `fecha` anterior o igual no influyen en el cálculo, así que quien lee de la base de datos puede limitarse a `fecha > inicioVentanaEventos(ahora)`.

## Endpoint público (`GET /api/calle/publico`, S7)

Sin login. Devuelve `[{_id, name, positionMarker, disponibilidad, historico, trazado?}]` para cada calle y nada más; `trazado` ([datos](data.md)) solo está en las calles que lo tienen (tests de `tests/publico.test.mjs` comprueban el conjunto exacto de claves con y sin token, y con un token falso). Por petición (`routes/calle.routes.js`):

1. Una consulta de calles con `lean()` y proyección `{name, positionMarker, trazado}` (sin coches ni virtuales).
2. **Una sola** consulta de eventos para todas las calles: `{calle: {$in: ids de las calles}, fecha: {$gt: inicioVentanaEventos(ahora), $lte: ahora}}`, con `lean()` y proyección `{calle, tipo, valor, usuario, fecha}`, servida por el índice `{calle: 1, fecha: -1}` (advisory R4-001). Los eventos de calles borradas no se leen (advisory A2).
3. `calcularDisponibilidad` por calle con sus eventos. El `usuario` solo se usa para deduplicar; nunca sale en la respuesta.

## Avisos en tiempo real (`GET /api/calle/publico/cambios`)

Sin login. Server-Sent Events para que el mapa público se actualice sin recargar ([ADR 0005](../../adr/0005-change-stream-y-sse-para-el-mapa.md), `services/cambiosPublicos.js`). Va antes de `/:calleId` en `routes/calle.routes.js`.

- Respuesta `200` con `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no` y el CORS del resto de la API. Lo primero que se envía es `retry: 5000\n\n`; después, el comentario `: latido\n\n` cada 25 s.
- Cada aviso es exactamente `event: cambio\ndata: {}\n\n`: ni ids, ni usuarios, ni tipos, ni fechas. El cliente vuelve a pedir `GET /api/calle/publico`.
- Detección: **un** change stream de MongoDB por proceso sobre `eventos` (insert y, al borrar una cuenta, delete) y `calles` (insert, update, replace, delete), con proyección mínima (`_id`, `operationType`). Ve las escrituras de la API y de procesos externos (`npm run simulate:dinamico`). Se abre con el primer suscriptor y se cierra con el último. Los cambios de `users` y `cars` no avisan.
- Agrupación: como mucho un `cambio` por suscriptor cada 1000 ms; un cambio dentro del intervalo se envía al final, nunca se pierde.
- Si el stream falla, cada suscriptor recibe un `cambio` y se reabre tras 1 s, 2 s, 4 s… hasta 30 s, mientras queden suscriptores. Al volver a escuchar, cada suscriptor recibe otro `cambio` (agrupado como siempre), así que lo escrito durante la espera no se pierde. Quien se suscribe con una reapertura pendiente no abre el stream antes: espera a esa reapertura y recibe su `cambio`. La espera vuelve a 1 s solo cuando el stream reabierto aguanta 30 s sin fallar o entrega un cambio.
- Límites: 5 conexiones simultáneas por IP (`req.ip`, como `loginThrottle`; detrás de un proxy, con `TRUST_PROXY`) y 500 en total. Por encima, `429` `{ "errorMessage": "Demasiadas conexiones de actualización. Inténtalo más tarde." }`. Al cerrar el cliente se libera su hueco y se limpian sus temporizadores.
- Apagado: con SIGINT/SIGTERM, `server.js` cierra las respuestas SSE y el stream, deja de aceptar conexiones, desconecta Mongoose y sale con `0` (forzado a los 5 s).

Tests: `tests/cambios.test.mjs` (servidor HTTP real, incluido un proceso externo `simulate:demo` + `simulate:dinamico`).

## Niveles

Se mira primero la señal más fiable y reciente. Prioridad: **1 > 1b > 2 > 3**.

| Nivel | Señal | Lo que muestra la app |
|---|---|---|
| `1` | `hueco_libre` sin consumir de los últimos 15 min | "Hueco avisado hace N min" |
| `1b` | `huecos_vistos` de los últimos 15 min (el más reciente) | "Un vecino vio 1-2 huecos hace N min" (`pocos`) / "…varios huecos…" (`varios`) / "Hace N min no había sitio" (`ninguno`) |
| `2` | Base histórica con al menos 3 llegadas | "Normalmente hay sitio a esta hora" / "A veces hay sitio" / "Suele estar difícil" |
| `3` | Nada de lo anterior | "Sin datos todavía · ¿nos ayudas?" |

## Reglas

- **Ventana de los últimos 15 min:** un aviso está dentro si tiene **menos** de 15 min (`ahora − fecha < 15 min`). Hace 14:59 está dentro; hace 15:00 o 15:01 ya no.
- **Minutos (`minutos`):** minutos enteros desde el evento, redondeando hacia abajo (14:59 → `14`). Nunca negativos, porque los eventos futuros se ignoran.
- **Hueco consumido:** se recorren los eventos en orden de fecha; cada `aparcado` consume el `hueco_libre` pendiente de ese mismo usuario o, si no tiene, el **más antiguo** (de otros, como mucho uno por usuario, [abajo](#límites-por-usuario-s14)). El nivel 1 muestra el `hueco_libre` pendiente más reciente que siga dentro de la ventana.
  - Un `aparcado` solo consume huecos **anteriores**: si un `aparcado` y un `hueco_libre` tienen la misma fecha, el hueco no se consume.
  - Un `hueco_libre` deja de estar pendiente cuando sale de la ventana: un `aparcado` no gasta un aviso que ya tenía 15 min o más en ese momento, y pasa a consumir el siguiente aviso vigente.
- **Base histórica:** solo eventos de las últimas 8 semanas (`fecha > ahora − 8 × 7 días`) cuya franja local coincide con la de `ahora`: mismo **tipo de día** (laborable lunes–viernes / fin de semana sábado–domingo) y misma **hora** local (de `HH:00:00` a `HH:59:59`) en `Europe/Madrid`.
  - `con_sitio` = `aparcado` + `habia_sitio`; `llegadas` = `con_sitio` + `no_habia_sitio`. `hueco_libre` y `huecos_vistos` no son llegadas.
  - `base = (con_sitio + 2) / (llegadas + 4)`.
  - `base > 0.65` → `normalmente`; `base < 0.35` → `dificil`; en otro caso (también exactamente `0.65` y `0.35`) → `a_veces`.
  - Con menos de 3 llegadas, `historico` es `null`.
- **Hora de Madrid:** el día y la hora locales se obtienen con `Intl.DateTimeFormat` y `timeZone: "Europe/Madrid"`, así que el cambio de hora (último domingo de marzo y de octubre) se respeta: las 10:30 de un domingo de verano (08:30 UTC) se comparan con las 10:30 del domingo anterior en invierno (09:30 UTC). Un domingo a las 23:30 UTC es lunes 00:30 en Madrid y cuenta como laborable.
- `historico` se devuelve también cuando el nivel es `1` o `1b`, para que la ficha de la calle lo muestre.

## Límites por usuario (S14)

Una sola cuenta no debe controlar la señal de una calle (advisories R1-001 y R1-002). Antes de calcular, por calle:

- **Niveles 1 y 1b:** de cada `usuario` solo cuenta su **último** `hueco_libre` y su **último** `huecos_vistos`; un aviso nuevo sustituye al suyo que siga pendiente. Ejemplo: Ana avisa dos huecos (09:50 y 09:55) y Luis aparca a las 09:57 → el aparcado de Luis consume el de las 09:55 (el único de Ana que cuenta) y la calle pasa a nivel 3. Con dos usuarias distintas quedaría un hueco.
  - Aparcar y liberar en bucle deja como mucho un hueco de ese usuario.
  - Los `aparcado` no se deduplican, pero cada `usuario` consume como mucho **un** `hueco_libre` de otros por calle dentro de la ventana de 15 min: si ya consumió uno hace menos de 15 min, sus siguientes `aparcado` solo pueden consumir el suyo, que no gasta ese turno. Así una cuenta no borra los huecos avisados por otros vecinos. Un `aparcado` que no encontró huecos pendientes no gasta ese turno.
  - Quien se va y vuelve a aparcar en la misma calle, las veces que sea, solo consume sus propios avisos: los de los demás siguen visibles.
- **Base histórica:** cada `usuario` cuenta como mucho **una llegada por calle y por día y hora locales** (`Europe/Madrid`, p. ej. lunes 14/12 de 10:00 a 10:59); si envía varias, cuenta la **última**. El mismo usuario en días distintos cuenta una vez por día.
- Los eventos **sin `usuario`** (p. ej. una cámara futura, `fuente: "camara"`) no se deduplican, y un `aparcado` sin `usuario` siempre puede consumir un hueco.
- Además, `POST /api/calle/:calleId/eventos` responde `429` "Ya has avisado hace poco en esta calle" si el mismo usuario repite el mismo `tipo` en la misma calle en menos de 10 min, y no guarda nada ([flujos](../aparcamiento/flows.md#avisos-de-vecinos-post-apicallecalleideventos)).
- **Riesgo residual:** varias cuentas coordinadas siguen pudiendo mover la señal de una calle (cada una cuenta una vez). Ver [modelo de amenazas](../../security/threat-model.md).

Tests: `one usuario cannot control a calle (S14)` en `tests/disponibilidad.test.mjs` y `one usuario repeating events cannot steer the calle` en `tests/publico.test.mjs`.

## Constantes (hipótesis)

Todas están en el objeto `CONFIG` de `services/disponibilidad.js`. Son **hipótesis iniciales** de la propuesta y se ajustarán con los datos reales del piloto.

| Constante | Valor | Significado |
|---|---|---|
| `zonaHoraria` | `"Europe/Madrid"` | Zona de los días y horas de la base histórica |
| `ventanaAvisosMin` | `15` | Minutos que se muestra un `hueco_libre` o un `huecos_vistos` |
| `semanasHistorico` | `8` | Semanas hacia atrás de la base histórica |
| `llegadasMinimas` | `3` | Llegadas mínimas para mostrar la base histórica |
| `umbralNormalmente` | `0.65` | Por encima: "Normalmente hay sitio" |
| `umbralDificil` | `0.35` | Por debajo: "Suele estar difícil" |
| `priorConSitio` | `2` | Visitas imaginarias con sitio (`+2`) |
| `priorLlegadas` | `4` | Visitas imaginarias en total (`+4`) |

## Ejemplo (calle Feria, martes 10:00)

1. En las últimas 8 semanas, en días laborables entre las 10:00 y las 10:59, hubo 12 llegadas y 9 con sitio: `(9 + 2) / (12 + 4) = 0.69` → nivel `2`, `normalmente`.
2. A las 10:02 Ana libera su coche (`hueco_libre`) → nivel `1`, "Hueco avisado hace 0 min".
3. A las 10:06 Luis aparca (`aparcado`) → consume el hueco de Ana y se vuelve al nivel `2`, `normalmente`. El aparcado de Luis también es una llegada con sitio de la franja: `llegadas` pasa a 13.

El test `worked example (S6)` de `tests/disponibilidad.test.mjs` comprueba estos tres pasos.

## Formas de salida

`calcularDisponibilidad` devuelve `{ disponibilidad, historico }` con las formas del endpoint público (S7):

```js
// disponibilidad, una de:
{ nivel: "1",  tipo: "hueco_avisado", minutos }
{ nivel: "1b", tipo: "huecos_vistos", valor /* "ninguno" | "pocos" | "varios" */, minutos }
{ nivel: "2",  tipo: "historico", categoria /* "normalmente" | "a_veces" | "dificil" */, llegadas }
{ nivel: "3",  tipo: "sin_datos" }

// historico:
{ categoria, llegadas }   // o null con menos de 3 llegadas
```
