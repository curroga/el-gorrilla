---
title: Coches — visión general
owner: curroga
sources:
  - routes/cars.routes.js
  - models/Cars.models.js
  - models/Calles.model.js
  - error-handling/index.js
verified: 5b04d6c
status: current
---

# Coches

Cada usuario registra sus [coches](../../glossary.md) y solo él puede verlos, editarlos y borrarlos por `/api/car`. Borrar un coche lo saca a la vez de las calles donde esté aparcado.

Casos de uso:

- Listar mis coches (`routes/cars.routes.js:GET /`, filtra por `owner: req.payload._id`).
- Crear un coche; el dueño es siempre el usuario del token (`POST /`). [Máximo 10 por usuario](data.md#máximo-de-coches).
- Ver y editar un coche propio (`GET /:carId`, `PATCH /:carId`).
- Borrar un coche propio y liberar su plaza (`DELETE /:carId`, en una [transacción](../../glossary.md)).

Aparcar, mover y liberar un coche está en [aparcamiento](../aparcamiento/README.md). Los endpoints y sus códigos están en [Endpoints de la API](../../../Readme.md#endpoints-de-la-api).

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    client["Cliente web (externo)"]
    subgraph api["Contenedor API (Express)"]
        auth["isAuthenticated"]
        routes["cars.routes.js"]
        tx["mongoose.connection.transaction<br/>(POST y DELETE)"]
        cars["Cars model"]
        calles["Calles model"]
        errh["error-handling/index.js"]
    end
    db[("MongoDB replica set: cars, calles")]
    client -->|"HTTP JSON + Bearer"| auth --> routes
    routes --> cars
    routes --> tx
    tx -->|"findOneAndDelete"| cars
    tx -->|"updateMany $pull coches"| calles
    cars --> db
    calles --> db
    routes -->|"ValidationError / CastError"| errh
```

| Componente | Responsabilidad | Código |
|---|---|---|
| Rutas de coches | CRUD limitado al dueño; responde `404 {"errorMessage":"Coche no encontrado"}` tanto si no existe como si es ajeno | `routes/cars.routes.js` |
| Transacción de alta | Cuenta los coches del usuario y crea el nuevo; las altas simultáneas del mismo usuario van una tras otra | `routes/cars.routes.js:POST /` |
| Transacción de borrado | Borra el coche (solo si es del usuario) y hace `$pull` del id en todas las calles; o todo o nada | `routes/cars.routes.js:DELETE /:carId` |
| Modelo `Cars` | Esquema; `parkVersion` y `matriculaNormalizada` ocultos (`select: false`); índice único parcial `{ owner, matricula }` | `models/Cars.models.js` |
| Manejador de errores | `400` por datos no válidos, `404` por id mal formado | `error-handling/index.js` |

## Reglas de propiedad

| Operación | Cómo se comprueba el dueño | Código |
|---|---|---|
| Listar | Filtro `{ owner: req.payload._id }` | `GET /` |
| Crear | `owner` lo pone el servidor desde el token; el body no puede cambiarlo | `POST /` |
| Ver | `findById` y después `owner?.toString() !== req.payload._id` → `404` (también sin `owner`) | `GET /:carId` |
| Editar | `findOneAndUpdate` con filtro `{ _id: carId, owner: req.payload._id }` y `runValidators` | `PATCH /:carId` |
| Borrar | Filtro `{ _id: carId, owner: req.payload._id }` dentro de la transacción | `DELETE /:carId` |

No hay excepción para el admin en estas rutas: un admin tampoco ve ni borra coches ajenos por `/api/car`. Solo puede liberar coches ajenos de una calle (ver [aparcamiento](../aparcamiento/README.md)).

## Depende de / lo usan

- Usa: [autenticación](../auth/README.md) (`isAuthenticated`, `req.payload._id`), MongoDB como réplica (*replica set*) por las transacciones (ver [ADR 0001](../../adr/0001-replica-set-y-transacciones.md)), el modelo de [calles](../calles/README.md).
- Lo usan: [aparcamiento](../aparcamiento/README.md) (solo aparca coches propios y escribe `parkVersion`); [calles](../calles/README.md) al hacer `populate("coches")`.

## Documentos de esta funcionalidad

- [Modelo de datos](data.md): entidad `Cars`.
- [Flujos](flows.md): crear y borrar un coche (con la carrera contra un aparcamiento).
- No hay `states.md` aquí: `Cars` no tiene campo de estado. Su único ciclo de vida (aparcado / no aparcado) está en [aparcamiento/states.md](../aparcamiento/states.md).

## Hallazgos

- `F-COCHES-1` (resuelto, #21): `owner` sigue sin ser obligatorio en el esquema, pero `GET /:carId` compara con `owner?.toString()` y `PATCH` filtra por `owner`: un coche sin dueño responde `404` (test "car without owner (S3)").
- `F-COCHES-3` (resuelto, #23): la matrícula se normaliza, tiene formato y es única por dueño; ver [data.md](data.md#matrícula). Las matrículas guardadas antes no se migran.
- `F-COCHES-4`: los coches de cualquier usuario se ven en `GET /api/calle` por el `populate` (ver `F-CALLES-4` en [calles](../calles/README.md#hallazgos)), aunque `/api/car` los oculta a quien no es su dueño.

## Open questions

- ¿Debe el admin poder ver o borrar coches de otros usuarios? (owner: curroga)

## Ver también

[Datos](data.md) · [Flujos](flows.md) · [Glosario](../../glossary.md) · [ADR 0001](../../adr/0001-replica-set-y-transacciones.md)
