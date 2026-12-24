---
title: Calles — flujos
owner: curroga
sources:
  - routes/calle.routes.js
  - models/Calles.model.js
  - error-handling/index.js
verified: 5b04d6c
status: current
---

# Flujos de calles

El flujo de aparcar y liberar está en [aparcamiento/flows.md](../aparcamiento/flows.md). La autenticación previa (`isAuthenticated`, `isAdmin`) se describe en [auth/flows.md](../auth/flows.md#petición-protegida-isauthenticated--isadmin).

## Admin edita una calle (`PATCH /api/calle/:calleId`)

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant R as calle.routes.js PATCH
    participant M as Calles model
    participant DB as MongoDB calles
    participant E as error-handling
    A->>R: PATCH {name?, numAparcamientos?, ocupadosExternos?, positionMarker?, trazado?}
    Note over R: numOcupados y numLibres del body se ignoran
    alt ocupadosExternos presente y no es entero mayor o igual que 0
        R-->>A: 400 "ocupadosExternos debe ser un número entero mayor o igual que 0"
    else trazado presente y no válido
        R-->>A: 400 "El trazado debe ser una lista de 2 a 100 puntos [latitud, longitud] válidos"
    else
        Note over R: filtro $expr: externos resultantes <= plazas resultantes<br/>(se omite si las plazas enviadas no son válidas)
        R->>M: findOneAndUpdate({_id, $expr}, cambios, runValidators)
        alt id mal formado
            M->>E: CastError en _id
            E-->>A: 404 {errorMessage: "Recurso no encontrado"}
        else datos que no cumplen el modelo
            M->>E: ValidationError o CastError de campo
            E-->>A: 400 {errorMessage} y no se guarda nada
        else no se escribe y la calle existe (externos superan las plazas)
            M-->>R: null
            R->>DB: exists(_id)
            R-->>A: 400 "Los ocupados por coches de fuera de la app no pueden superar las plazas totales." sin cambios
        else calle inexistente
            M-->>R: null
            R-->>A: 404 {errorMessage: "Calle no encontrada"}
        else
            M->>DB: update (los campos undefined no se tocan)
            R-->>A: 200 "todo bien, documento actualizado"
        end
    end
```

- `ocupadosExternos` acepta un número entero `>= 0` o un texto de solo dígitos (el formulario lo envía como texto); rechaza `-1`, `"abc"`, `1.5`, `""`, `null`, `" "`, `true`, `[3]` y `"1e1"` (test `it.each` "rejects the adjustment %j with 400 and changes nothing").
- `trazado` omitido conserva el guardado; `null` o `[]` lo borra (`$unset`); cualquier otro valor debe ser una lista de 2 a 100 puntos `[latitud, longitud]` numéricos y dentro de rango, o responde `400` sin cambiar ningún campo. `POST /` lo valida igual y, sin trazado, guarda la calle sin ese campo (`tests/trazado.test.mjs`). Como cualquier edición de `calles`, el cambio avisa al mapa público por el [change stream](disponibilidad.md#avisos-en-tiempo-real-get-apicallepublicocambios).
- Regla de plazas (issue #16): los externos resultantes (enviados o guardados, con el respaldo de `numOcupados` de calles antiguas) no pueden superar las plazas resultantes. Igualdad aceptada. Reducir `numAparcamientos` por debajo de los externos guardados o subir los externos por encima de las plazas guardadas responde `400` sin cambios. La regla va en el filtro de la escritura, no en una lectura previa: un `PATCH` simultáneo no puede colarse entre la comprobación y la escritura.
- Los coches de la app no cuentan para la regla: la calle puede quedar [Sobreocupada](states.md) por coches de la app.
- `POST /` (crear) acepta `ocupadosExternos` opcional (issue #18): primero el mismo formato que `PATCH` (`400 "ocupadosExternos debe ser un número entero mayor o igual que 0"`), luego los requisitos del modelo (`400` con sus mensajes) y, con los valores convertidos, la regla de plazas (`400 "Los ocupados por coches de fuera de la app no pueden superar las plazas totales."`). En todos los casos no guarda nada. Si todo es válido responde `201 "todo bien, creada la calle en la DB"`. Sin `ocupadosExternos`, la calle se guarda sin ese campo, como antes.

## Leer una calle con ocupación calculada (`GET /api/calle/:calleId`)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant R as calle.routes.js GET
    participant M as Calles model
    participant DB as MongoDB
    U->>R: GET /api/calle/:calleId
    R->>DB: findById + populate("coches")
    alt id mal formado (CastError en _id)
        R-->>U: 404 {errorMessage: "Recurso no encontrado"} (error-handling)
    else no existe
        R-->>U: 404 {errorMessage: "Calle no encontrada"}
    else existe
        DB-->>M: documento guardado
        M->>M: pre init: si falta ocupadosExternos usa numOcupados antiguo
        M->>M: virtuals numOcupados y numLibres
        R->>R: proyectar coches por dueño y rol vigente
        R-->>U: 200 calle + coches visibles + numOcupados + numLibres
    end
```

`GET /api/calle` hace lo mismo para todas las calles con `Calles.find().populate("coches")`.

## Favoritos

El flujo siguiente empieza después de autenticar la petición. Si la cuenta ya no existe, `isAuthenticated` responde `401` con `{ errorMessage: "Token no valido o no hay token" }` antes de llegar al handler, aunque el JWT siga vigente.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant R as calle.routes.js favoritos
    participant DB as MongoDB
    U->>R: POST /favoritos/:calleId
    R->>DB: Incrementar la versión de la calle (en transacción)
    alt la calle no existe
        R-->>U: 404 {errorMessage: "Calle no encontrada"}
    else la calle existe
        R->>DB: User.findByIdAndUpdate($addToSet favoritos, session)
        R->>DB: Restaurar la versión de la calle antes de confirmar
        R-->>U: 200 {message: "Calle añadida a favoritos"}
    end
    U->>R: GET /favoritos
    R->>DB: User.findById(payload._id).select("favoritos").lean()
    R->>DB: Calles.find(_id in favoritos) + populate("coches")
    R->>R: proyectar coches sin cambiar los contadores
    R-->>U: 200 lista de calles con coches visibles
    U->>R: DELETE /favoritos/:calleId
    R->>DB: User.findByIdAndUpdate($pull favoritos)
    R-->>U: 200 {message: "Calle eliminada de favoritos"}
```

- Añadir dos veces la misma calle deja un solo favorito (`$addToSet`; test "adds a favorite once, lists it and removes it").
- Un `calleId` mal formado responde `400` tanto al añadir como al quitar un favorito.

## Borrado de calles

`DELETE /api/calle/:calleId` (solo admin) comprueba en la transacción si alguna referencia de `coches` corresponde a un coche existente. Si la calle no existe devuelve `404 {"errorMessage":"Calle no encontrada"}`; si existe algún coche referenciado responde `409` con `{ errorMessage: "Retira los coches aparcados antes de borrar la calle." }`, sin cambios. Las referencias huérfanas no impiden borrar. Esta comprobación solo se hace al pedir el borrado: no retira coches, no ejecuta limpiezas automáticas ni cambia las lecturas.

En caso de éxito se borra la calle y se hace `$pull` de su id en todos los usuarios que la tienen en favoritos, en la misma transacción. Aparcar escribe en la calle, por lo que un aparcamiento simultáneo y el borrado no pueden confirmarse sobre la misma versión. Añadir un favorito escribe la misma calle (`$inc` de `__v`) para que una petición simultánea de borrado provoque un conflicto de escritura y se reintente: si gana el alta, el borrado retira ese favorito; si gana el borrado, el alta devuelve `404`. La transacción restaura la versión original antes de confirmar. Añadir o repetir un favorito no modifica la ficha de la calle.
