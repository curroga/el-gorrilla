---
title: Coches — modelo de datos
owner: curroga
sources:
  - models/Cars.models.js
  - routes/cars.routes.js
  - routes/calle.routes.js
verified: 5b04d6c
status: current
---

# Modelo de datos: Cars

```mermaid
erDiagram
    USER ||--o{ CARS : "owner"
    CALLES |o--o{ CARS : "coches (aparcados)"
    CARS {
        ObjectId _id PK
        string modelo "obligatorio"
        string matricula "obligatoria, normalizada, única por dueño"
        string color
        ObjectId owner FK "ref User"
        number parkVersion "interno, select false"
        boolean matriculaNormalizada "interno, select false"
        date aparcadoDesde "opcional, solo en la lista del dueño"
        date createdAt
        date updatedAt
    }
```

Colección MongoDB: `cars` (modelo `Cars`, `models/Cars.models.js`). `USER` está en [auth/data.md](../auth/data.md) y `CALLES` en [calles/data.md](../calles/data.md). Un coche no guarda en qué calle está: la relación vive en `Calles.coches`.

## Diccionario de datos

| Entidad.campo | Tipo | Significado | Valores válidos | Unidades | Escrito por |
|---|---|---|---|---|---|
| `Cars.modelo` | String | Modelo del coche | Obligatorio: "El modelo es obligatorio"; máx. 50 caracteres | — | `routes/cars.routes.js:POST /`, `PATCH /:carId` |
| `Cars.matricula` | String | Matrícula | Obligatoria: "La matrícula es obligatoria". Se guarda en mayúsculas sin espacios ni guiones; de 4 a 10 letras y números con al menos un número; única por dueño (ver [Matrícula](#matrícula)) | — | `POST /`, `PATCH /:carId` |
| `Cars.color` | String | Color | Opcional; máx. 30 caracteres; un tipo equivocado (p. ej. un objeto) → `400 "Formato de datos no válido"` | — | `POST /`, `PATCH /:carId` |
| `Cars.owner` | ObjectId → `User` | Dueño del coche | El `_id` del token; no obligatorio en el esquema. Un coche sin `owner` (creado fuera de la API) responde `404` en `GET` y `PATCH /:carId` | — | `POST /` (`owner: req.payload._id`); nunca se edita |
| `Cars.aparcadoDesde` | Date | Llegada del coche a la calle actual | Opcional; misma `fecha` que el evento `aparcado` | ISO 8601 UTC en la API | Servidor, en la transacción de aparcamiento |
| `Cars.parkVersion` | Number | [Bloqueo de aparcamiento](../../glossary.md): contador que cada aparcamiento incrementa para que dos operaciones sobre el mismo coche choquen | Entero creciente; ausente hasta el primer aparcamiento | — | `routes/calle.routes.js:POST /:calleId/coches/:cocheId` (`$inc`, con `timestamps: false`) |
| `Cars.matriculaNormalizada` | Boolean | Marca interna: la API guardó la matrícula ya normalizada y validada; solo estos coches entran en el índice único | `true` o ausente (coches anteriores a la regla o creados fuera de la API) | — | `POST /`, `PATCH /:carId` cuando llega `matricula` |
| `Cars.createdAt`, `Cars.updatedAt` | Date | Marcas de tiempo | — | — | Mongoose (`timestamps: true`); aparcar no cambia `updatedAt` |

- `parkVersion` nunca se envía al cliente (`select: false`) y aparcar no toca `updatedAt` (test "the internal lock written by parking is not sent to clients and does not touch updatedAt").
- Si una transacción de aparcamiento se aborta, `parkVersion` no se guarda (test "a server-rejected pull while moving rolls the whole move back").

## Hora de llegada

Solo `GET /api/car` devuelve `aparcadoDesde` al dueño. No aparece en el detalle del coche ni en las calles. Si han pasado más de 12 horas, el cliente puede preguntar «¿Sigues aparcado en [calle]?». Si falta la fecha, incluso en aparcamientos antiguos, no se deduce de `updatedAt` ni del historial del usuario.

Editar el coche o repetir el aparcamiento en la misma calle conserva la fecha. Cambiar de calle registra una nueva llegada. Al retirar el coche (también si lo retira un administrador), se elimina la fecha en la misma transacción. Una calle con coches aparcados no se puede borrar.

## Matrícula

- Normalización al crear y al editar: mayúsculas, sin espacios ni guiones (`"1234 bcd"` y `"1234-bcd"` → `"1234BCD"`). Admite matrículas antiguas y extranjeras.
- Formato tras normalizar: `^(?=.*[0-9])[A-Z0-9]{4,10}$`. Si no cumple → `400 {"errorMessage":"La matrícula debe tener de 4 a 10 letras y números, con al menos un número."}` y no se guarda nada. Vacía o ausente sigue respondiendo `400 "La matrícula es obligatoria"`.
- Única por dueño: al crear o editar, se compara también con las matrículas antiguas de ese dueño usando la misma normalización (`"1234 ABC"` y `"1234ABC"` son equivalentes). Si otro coche del dueño tiene una matrícula equivalente → `409 {"errorMessage":"Ya tienes un coche con esa matrícula."}`. Dos usuarios pueden registrar la misma (coche compartido). El coche que se edita no se compara consigo mismo.
- Altas o ediciones simultáneas: índice único `{ owner: 1, matricula: 1 }` con `partialFilterExpression: { matriculaNormalizada: true }`; el error `E11000` se responde con el mismo `409` (tests "creates exactly one car when the same plate is sent concurrently" y "lets only one of two concurrent edits take the same plate").
- Los datos guardados no se migran. Las matrículas antiguas se normalizan solo para compararlas. Un coche anterior con matrícula fuera de formato puede editar el resto de campos si no envía `matricula`.
- En `PATCH`, el orden es `404` (coche inexistente o ajeno) antes que `400` o `409`.

## Máximo de coches

- Cada usuario puede crear coches hasta tener 10. Con 10 o más → `409 {"errorMessage":"Ya tienes 10 coches, el máximo por usuario. Borra uno para añadir otro."}`. Quien ya tenía más los conserva y los puede editar. Un dato no válido (`400`) o una matrícula repetida se comprueban antes.
- Altas simultáneas: cada alta va en una transacción que incrementa `User.carsVersion`, cuenta los coches y crea el nuevo. Dos altas del mismo usuario chocan al escribir ese campo, así que MongoDB repite una después de la otra y ninguna cuenta con datos viejos (test "simultaneous creations never pass the limit"). Si la cuenta se borra a la vez, el alta responde `401` y no guarda el coche.

## Validación (400)

- `modelo` (50) y `color` (30) tienen longitud máxima al crear y al editar. Un coche antiguo que las supera puede editar sus otros campos, también si la petición reenvía el mismo texto largo: ese campo no se valida ni se escribe.

Los mensajes exactos están en [Datos no válidos (400)](../../../Readme.md#datos-no-válidos-400) y en [errores](../../operations/errors.md). En `PATCH`, los campos que no llegan no cambian (test "PATCH leaves the omitted fields unchanged").

## Retención

Un coche se borra definitivamente con `DELETE /:carId` o al borrar la cuenta de su dueño (`DELETE /api/auth/me`). Retención: TBD (owner: curroga).
