---
title: Coches — flujos
owner: curroga
sources:
  - routes/cars.routes.js
  - routes/calle.routes.js
  - models/Cars.models.js
verified: 5b04d6c
status: current
---

# Flujos de coches

## Crear un coche (`POST /api/car`)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant R as cars.routes.js POST
    participant M as Cars model
    participant DB as MongoDB cars
    participant E as error-handling
    U->>R: POST /api/car {modelo, matricula, color}
    R->>R: normalizar matrícula (mayúsculas, sin espacios ni guiones)
    alt matrícula fuera de formato
        R-->>U: 400 {errorMessage: "La matrícula debe tener de 4 a 10 letras y números, con al menos un número."}
    else el usuario ya tiene una matrícula equivalente (también si es antigua)
        R-->>U: 409 {errorMessage: "Ya tienes un coche con esa matrícula."}
    else
        R->>M: validate({..., owner: payload._id, matriculaNormalizada: true})
        alt falta modelo o matricula, texto demasiado largo o tipo equivocado
            M->>E: ValidationError
            E-->>U: 400 {errorMessage} y no se guarda nada
        else el usuario ya tiene 10 coches (transacción: $inc carsVersion, contar)
            R-->>U: 409 {errorMessage: "Ya tienes 10 coches, el máximo por usuario. Borra uno para añadir otro."}
        else alta simultánea con la misma matrícula
            DB-->>R: E11000 (índice único owner + matricula)
            R-->>U: 409 {errorMessage: "Ya tienes un coche con esa matrícula."}
        else
            M->>DB: insert y commit
            R-->>U: 201 "Coche creado en la BD"
        end
    end
```

## Borrar un coche (`DELETE /api/car/:carId`)

El borrado y la liberación de su plaza van en una transacción (`mongoose.connection.transaction`, que usa `ClientSession.withTransaction` del driver de MongoDB).

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant R as cars.routes.js DELETE
    participant T as Transacción
    participant C as MongoDB cars
    participant K as MongoDB calles
    U->>R: DELETE /api/car/:carId
    R->>T: transaction(session)
    loop mientras haya error transitorio (conflicto de escritura)
        T->>C: findOneAndDelete({_id, owner: payload._id})
        alt no existe o es ajeno
            T-->>R: false
        else borrado
            T->>K: updateMany({coches: carId}, $pull coches)
            T->>T: commit
            T-->>R: true
        end
    end
    alt false
        R-->>U: 404 {errorMessage: "Coche no encontrado"}
    else true
        R-->>U: 200 "Coche borrado"
    else error no transitorio o tiempo agotado
        R-->>U: 500 genérico (error-handling), nada aplicado
    end
```

- Saca el coche de **todas** las calles, también de copias duplicadas antiguas (test "unparks the car from every street, including duplicates").
- Un usuario que no es el dueño recibe `404` y el coche sigue aparcado (test "does not unpark a car when another user tries to delete it").
- Carrera con un aparcamiento: aparcar también escribe el coche (`parkVersion`), así que ambas transacciones chocan y una se reintenta. O el aparcamiento ocurre antes (y el borrado lo saca de la calle) o ve que el coche ya no existe y responde `404`. Nunca queda en una calle el id de un coche borrado (tests "deleting a car while it is being parked never leaves its id on a street" y "...while it is being moved..."). Detalle en [aparcamiento/flows.md](../aparcamiento/flows.md).
- Reintentos: los decide el driver de MongoDB (`node_modules/mongodb/lib/sessions.js:ClientSession.withTransaction`) para errores `TransientTransactionError` y `UnknownTransactionCommitResult`, con un límite de tiempo interno del driver (`MAX_TIMEOUT = 120000` ms en la versión instalada). El código de la API no configura ni reintentos ni tiempo.

## Ver y editar un coche propio

`GET /:carId` busca el coche con `findById` y comprueba el dueño con `owner?.toString()`: un coche sin `owner` responde `404`, no `500`. `PATCH /:carId` comprueba el dueño y actualiza `modelo`, `matricula` y `color` en una sola operación atómica con `findOneAndUpdate({ _id: carId, owner: req.payload._id }, ...)` y `runValidators`. Los campos omitidos no cambian; si se aplica la edición, devuelve `200 "Coche actualizado"`.

Si llega `matricula` con contenido, se normaliza y, en este orden: coche inexistente o ajeno → `404`; formato no válido → `400`; otro coche propio con una matrícula equivalente (también si es antigua) → `409`. Una edición simultánea que gana la misma matrícula hace saltar el índice único (`E11000`) → `409`. Sin `matricula`, un coche antiguo con matrícula fuera de formato se edita igual (no se migran datos).

Ambas rutas responden `404 {"errorMessage":"Coche no encontrado"}` si el coche no existe o es ajeno. Si Mongoose rechaza los datos de `PATCH` antes de enviar la escritura, solo se comprueba si el coche es propio: se mantiene el `404` para un coche inexistente o ajeno y el `400` para datos inválidos de un coche propio. Un id mal formado responde `404 {"errorMessage":"Recurso no encontrado"}` (`error-handling/index.js`).
