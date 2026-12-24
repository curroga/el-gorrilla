---
title: Calles — visión general
owner: curroga
sources:
  - routes/calle.routes.js
  - models/Calles.model.js
  - models/messages.js
  - models/User.model.js
  - error-handling/index.js
verified: 5b04d6c
status: current
---

# Calles

Catálogo de [calles](../../glossary.md) con su número de [plazas](../../glossary.md), la ocupación calculada al leer y las calles favoritas de cada usuario. El administrador mantiene las calles; cualquier usuario autenticado las consulta y marca favoritas.

Casos de uso:

- Listar todas las calles con los coches aparcados que el usuario puede ver (`routes/calle.routes.js:GET /`).
- Ver una calle (`GET /:calleId`).
- Crear, editar y borrar calles, solo admin (`POST /`, `PATCH /:calleId`, `DELETE /:calleId` con `isAdmin`). El borrado solo se bloquea por coches aparcados que aún existan, no por referencias huérfanas. Si se borra la calle, se quita de todos los favoritos en la misma transacción.
- Ajustar a mano las plazas ocupadas por coches que no usan la app (`ocupadosExternos`, opcional al crear con `POST /` y al editar con `PATCH /:calleId`). Nunca puede superar `numAparcamientos`; los coches de la app sí pueden superarlo.
- Poner, cambiar o borrar el `trazado` de una calle, la línea con la que se pinta en el mapa (opcional en `POST /` y `PATCH /:calleId`, solo admin).
- Añadir, listar y quitar favoritos (`POST /favoritos/:calleId`, `GET /favoritos`, `DELETE /favoritos/:calleId`). Solo se pueden añadir calles que existan.

Aparcar y liberar coches en una calle (`/:calleId/coches/:cocheId`) está en [aparcamiento](../aparcamiento/README.md). Los endpoints y sus códigos están en [Endpoints de la API](../../../Readme.md#endpoints-de-la-api).

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    client["Cliente web (externo)"]
    subgraph api["Contenedor API (Express)"]
        auth["isAuthenticated / isAdmin"]
        crud["calle.routes.js<br/>CRUD de calles"]
        fav["calle.routes.js<br/>favoritos"]
        park["calle.routes.js<br/>aparcamiento (ver feature)"]
        calles["Calles model<br/>virtuals numOcupados / numLibres<br/>pre init: fallback legacy"]
        user["User model (favoritos)"]
        errh["error-handling/index.js"]
    end
    db[("MongoDB: calles, users, cars")]
    client -->|"HTTP JSON + Bearer"| auth
    auth --> crud
    auth --> fav
    auth --> park
    crud --> calles
    fav --> user
    fav --> calles
    calles --> db
    user --> db
    crud -->|"ValidationError / CastError"| errh
```

| Componente | Responsabilidad | Código |
|---|---|---|
| CRUD de calles | Lista y detalle con coches filtrados por usuario y rol vigente; alta, edición y borrado solo admin | `routes/calle.routes.js` (`GET /`, `GET /:calleId`, `POST /`, `PATCH /:calleId`, `DELETE /:calleId`) |
| Validación de `ocupadosExternos` | Acepta un entero `>= 0` como número o como texto de dígitos; si no, `400 "ocupadosExternos debe ser un número entero mayor o igual que 0"`. Si los externos resultantes superan las plazas resultantes, `400 "Los ocupados por coches de fuera de la app no pueden superar las plazas totales."` sin cambios | `routes/calle.routes.js:leerOcupadosExternos`, `POST /`, `PATCH /:calleId`; expresión `ocupadosExternosExpr` en `models/Calles.model.js` |
| Validación de `trazado` | Lista de 2 a 100 puntos `[latitud, longitud]` numéricos y dentro de rango; `null` o `[]` es "sin trazado". Si no, `400 "El trazado debe ser una lista de 2 a 100 puntos [latitud, longitud] válidos"` sin cambios. Se mira el valor recibido, antes de que Mongoose convierta textos en números | `routes/calle.routes.js:leerTrazado`; `trazadoValido` en `models/Calles.model.js` |
| Modelo `Calles` | Esquema, validación de `numAparcamientos`, virtuals de ocupación y lectura de calles antiguas | `models/Calles.model.js` |
| Favoritos | `$addToSet` / `$pull` sobre `User.favoritos`; la lista lee solo los ids del usuario (`select("favoritos").lean()`) y las calles con `Calles.find({_id: {$in: user.favoritos}})` | `routes/calle.routes.js` (rutas `/favoritos`) |
| Mensajes de validación | Textos compartidos con el manejador de errores | `models/messages.js` |
| Manejador de errores | `ValidationError` y `CastError` de campo → `400`; id mal formado → `404 {"errorMessage":"Recurso no encontrado"}` | `error-handling/index.js` |

La lista, el detalle y los favoritos aplican la misma [proyección privada de coches](../../../Readme.md#calles-apicalle). El mapa público no devuelve coches.

## Ocupación calculada

`numOcupados` y `numLibres` no se guardan: son virtuals de Mongoose y se envían en el JSON (`toJSON: { virtuals: true }`).

- `numOcupados = coches.length + plazasValidas(ocupadosExternos)` (`models/Calles.model.js:virtual numOcupados`).
- `numLibres = max(numAparcamientos - numOcupados, 0)` (`models/Calles.model.js:virtual numLibres`).
- `plazasValidas` cuenta solo un entero `>= 0`; cualquier otro valor guardado cuenta como `0`.
- Calles antiguas: si un documento no tiene `ocupadosExternos` pero sí un `numOcupados` guardado entero `>= 0`, el hook `pre("init")` lo usa como `ocupadosExternos` al leer, sin migrar los datos (test "uses a legacy stored numOcupados as the admin adjustment and ignores stored numLibres").
- `PATCH` ignora `numOcupados` y `numLibres` del cliente (test "ignores numOcupados and numLibres sent by the client"). Un `ocupadosExternos: 0` explícito anula el `numOcupados` antiguo.

Regla de plazas (issue #16): `ocupadosExternos <= numAparcamientos` con los valores resultantes de la edición (los enviados o, si no llegan, los guardados; en una calle antigua sin `ocupadosExternos`, su `numOcupados` válido). En `PATCH` la regla va en el filtro de la propia escritura (`$expr` con `ocupadosExternosExpr`), así que se comprueba contra lo guardado en ese instante: dos `PATCH` simultáneos válidos por separado no pueden dejar los externos por encima de las plazas (test "two concurrent PATCHes that are valid alone never leave ocupadosExternos above the spaces"). Si unas plazas enviadas no son válidas, responde el mensaje del modelo.

La cuenta solo se muestra: aparcar ya no la comprueba ([ADR 0004](../../adr/0004-avisos-como-eventos.md)), así que `numAparcamientos` es la capacidad de la calle y `numOcupados` puede superarla; ver [aparcamiento](../aparcamiento/README.md). Decisión de calcular al leer: [ADR 0002](../../adr/0002-ocupacion-calculada-al-leer.md).

## Depende de / lo usan

- Usa: [autenticación](../auth/README.md) (`isAuthenticated`, `isAdmin`, `req.payload._id`), MongoDB (colecciones `calles`, `users`, `cars` por el `populate`).
- Lo usan: [aparcamiento](../aparcamiento/README.md) (escribe `Calles.coches` y los eventos de cada calle, colección `eventos`, [datos](../aparcamiento/data.md)), [coches](../coches/README.md) (al borrar un coche lo saca de `Calles.coches`), el script de limpieza de coches fantasma.

## Documentos de esta funcionalidad

- [Modelo de datos](data.md): entidad `Calles` y la relación de favoritos.
- [Estados](states.md): estados derivados de ocupación de una calle.
- [Flujos](flows.md): edición de una calle por el admin, lectura con ocupación calculada y favoritos.
- [Niveles de disponibilidad](disponibilidad.md): cálculo al leer de los niveles 1, 1b, 2 y 3 a partir de los eventos de una calle (`services/disponibilidad.js`), con límites por usuario; lo sirve sin login `GET /api/calle/publico`.

## Hallazgos

- `F-CALLES-3`: el admin puede dejar `numAparcamientos` por debajo de `numOcupados` sin aviso cuando la diferencia son coches de la app, y desde el [ADR 0004](../../adr/0004-avisos-como-eventos.md) también aparcar en una calle llena. El JSON mostrará `numOcupados > numAparcamientos` y `numLibres = 0`. Desde el issue #16, `ocupadosExternos` por sí solo ya no puede superar las plazas. Ver [estados](states.md).
- `F-CALLES-5` (resuelto, issue #18): `POST /` acepta `ocupadosExternos` opcional con la misma validación que `PATCH`.
- `F-CALLES-6` (resuelto, issue #19): `GET /favoritos` ya no hace el `populate("favoritos")` sin uso; la respuesta no cambia (test "returns exactly the favorite streets, ignoring dangling ids and other streets").
- Los eventos de una calle borrada se conservan; el mapa público (`GET /api/calle/publico`) los ignora.

## Open questions

- Decidido (issue #16): solo se rechaza `ocupadosExternos > numAparcamientos`; los coches de la app pueden dejar la calle sobreocupada.
- Una calle antigua que ya guarda externos por encima de sus plazas rechaza cualquier `PATCH` que no lo corrija, incluso si solo cambia el nombre. Es intencionado: el formulario de edición envía siempre plazas y externos, así que el admin lo corrige en la misma edición.
- `positionMarker` no se valida en el servidor (longitud ni rango): ¿debe validarse? (owner: curroga)

## Ver también

[Datos](data.md) · [Estados](states.md) · [Flujos](flows.md) · [Disponibilidad](disponibilidad.md) · [Glosario](../../glossary.md) · [ADR 0002](../../adr/0002-ocupacion-calculada-al-leer.md) · [ADR 0004](../../adr/0004-avisos-como-eventos.md)
