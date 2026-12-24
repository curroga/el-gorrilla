---
title: Catálogo de errores
owner: curroga
sources:
  - error-handling/index.js
  - models/messages.js
  - models/**
  - routes/**
  - middlewares/auth.middlewares.js
  - db/index.js
  - server.js
verified: 5b04d6c
status: current
---

# Catálogo de errores

La API no usa códigos de error propios: cada error se identifica por su estado HTTP y su mensaje. Hay tres formas de cuerpo:

- `{ "errorMessage": "..." }`: los errores de negocio, autenticación y validación, incluidos todos los 404 de recurso (`"Calle no encontrada"`, `"Coche no encontrado"`, `"Recurso no encontrado"`).
- `{ "message": "..." }`: ruta inexistente (404) y error interno (500).

Desde el issue #26 los 404 de recurso no existente responden `{ errorMessage }` como el resto (antes, un texto JSON suelto). Los textos están en `models/messages.js` (`CALLE_NO_ENCONTRADA_MSG`, `COCHE_NO_ENCONTRADO_MSG`).

Los mensajes de validación de calles y coches (400) están en [Readme.md, "Datos no válidos (400)"](../../Readme.md#datos-no-válidos-400) y no se repiten aquí.

## Manejador central (`error-handling/index.js`)

| Estado | Cuerpo | Causa | Reintentable | Se produce en |
|---|---|---|---|---|
| 404 | `{ message: "This route does not exist" }` | Ruta inexistente | No | Primer middleware de `error-handling/index.js` |
| 401 | `{ errorMessage: "Token no valido o no hay token" }` | `UnauthorizedError`: sin cabecera, esquema distinto de `Bearer`, token no válido (p. ej. caducado o firmado con otro secreto), cuenta borrada o contraseña cambiada después de emitirse el token | Sí, tras volver a iniciar sesión si la cuenta existe | `middlewares/auth.middlewares.js:isAuthenticated` |
| 404 | `{ errorMessage: "Recurso no encontrado" }` | `CastError` sobre `_id`: id con formato inválido en la URL (p. ej. `GET /api/calle/not-an-id`, aparcar con `cocheId` mal formado) | No | Consultas por `_id` de `routes/calle.routes.js` y `routes/cars.routes.js` |
| 400 | `{ errorMessage: "<mensajes del modelo unidos por '. '>" }` | `ValidationError` de Mongoose al crear o editar una calle o un coche | No, sin corregir los datos | `Calles.create`, `Cars.create`, `findByIdAndUpdate(..., { runValidators: true })` |
| 400 | `{ errorMessage: "Formato de datos no válido" }` o el mensaje propio del campo (`NUM_APARCAMIENTOS_MSG`, `VALOR_EVENTO_MSG`) | `CastError` fuera de `_id`: valor de tipo equivocado al editar, o id mal formado al quitar un favorito | No | `castMessage` en `error-handling/index.js`, `models/messages.js:CUSTOM_CAST_MESSAGES` |
| 500 | `{ message: "Internal server error. Check the server console" }` | Cualquier otro error, incluidos los de los handlers `async` (Express 5 los reenvía) y fallos de MongoDB. Se registra con la pila ([Registro de errores](#registro-de-errores)). | Depende de la causa | Último caso de `error-handling/index.js` |

Errores del lector de cuerpo (`express.json`, `express.urlencoded`), antes de llegar a la ruta:

| Estado | Cuerpo | Causa | Reintentable |
|---|---|---|---|
| 400 | `{ errorMessage: "Formato de datos no válido" }` | JSON mal formado, o cuerpo comprimido que no se puede leer | No, sin corregir los datos |
| 413 | `{ errorMessage: "Los datos enviados son demasiado grandes" }` | Cuerpo de más de 100 kB (límite por defecto de Express) | No |
| 415 | `{ errorMessage: "Formato de datos no válido" }` | Juego de caracteres o compresión no admitidos | No |

### Registro de errores

Cada error se escribe con `console.error("ERROR", método, ruta, { nombre, tipo, codigo, campos })`: por ejemplo `ERROR POST /api/auth/login { nombre: 'SyntaxError', tipo: 'entity.parse.failed' }`. `campos` son los nombres de los campos del modelo afectados. Los errores inesperados (500) añaden las llamadas de la pila.

Nunca se escribe el cuerpo de la petición, ni un valor enviado, ni el mensaje del error: los de `JSON.parse`, Mongoose y MongoDB (`E11000`) repiten lo que envió el cliente, y así una contraseña podría acabar en los registros (`tests/registro-errores.test.mjs`).

## Errores de las rutas

| Estado | Cuerpo | Causa | Reintentable | Se produce en |
|---|---|---|---|---|
| 400 | `{ errorMessage: "Debe llenar todos los campos" }` | Falta `username`, `email` o `password` (registro), `username`/`password` (login), `passwordActual`/`passwordNueva` (cambio) o `password` (borrar la cuenta) | No | `routes/auth.routes.js` |
| 400 | `{ errorMessage: "Formato de datos no válido" }` | Algún campo del registro, del login, del cambio de contraseña o del borrado de la cuenta no es texto | No | `routes/auth.routes.js` |
| 400 | `{ errorMessage: "La contraseña debe de tener mínimo 8 caracteres, una mayúscula y un número" }` | Contraseña débil | No | `routes/auth.routes.js` (`POST /signup`, `PATCH /password`) |
| 400 | `{ errorMessage: "Debe escribir el email correctamente" }` | Email con formato inválido (`emailRegex`) | No | `routes/auth.routes.js` (`POST /signup`) |
| 400 | `{ errorMessage: "El nombre de usuario no puede superar los 30 caracteres" }`, `"El email no puede superar los 254 caracteres"` o `"La contraseña es demasiado larga: máximo 72 caracteres (las tildes, la ñ y los emojis ocupan más de uno)"` | Longitud máxima superada al registrarse o, la contraseña, también al cambiarla; se mide en bytes UTF-8 (72) | No, sin corregir los datos | `routes/auth.routes.js` (`POST /signup`, `PATCH /password`) |
| 400 | `{ errorMessage: "La contraseña nueva debe ser distinta de la actual" }` | Las dos contraseñas enviadas son iguales (en los 72 bytes que usa bcrypt) | No, con otra contraseña | `routes/auth.routes.js` (`PATCH /password`) |
| 403 | `{ errorMessage: "La contraseña actual no es correcta" }` | Contraseña incorrecta al cambiarla o al borrar la cuenta; no cambia nada | Sí, con la correcta | `routes/auth.routes.js` (`conPasswordActual`) |
| 409 | `{ errorMessage: "Eres el único administrador: nombra a otro antes de borrar tu cuenta" }` | No queda ningún otro administrador; no se borra nada | Sí, tras nombrar a otro | `routes/auth.routes.js` (`DELETE /me`) |
| 429 | `{ errorMessage: "Demasiados intentos con la contraseña. Inténtalo de nuevo más tarde." }` | Más de 10 contraseñas incorrectas del usuario en 15 min ([config.md](config.md#límite-de-contraseñas-incorrectas)) | Sí, más tarde | `routes/auth.routes.js` (`conPasswordActual`) |
| 429 | `{ errorMessage: "Demasiados registros desde esta conexión. Inténtalo de nuevo más tarde." }` | Más de 10 registros (creados o `409`) por IP en una hora; no se consulta la base de datos ([config.md](config.md#límite-de-registros)) | Sí, más tarde | `routes/auth.routes.js` (`POST /signup`) |
| 409 | `{ errorMessage: "El nombre de usuario o el email ya están en uso." }` | `username` o `email` ya registrados, también si llegan dos registros a la vez (error `11000`) | No | `routes/auth.routes.js` (`POST /signup`) |
| 401 | `{ errorMessage: "Credenciales no validas" }` | Usuario inexistente o contraseña incorrecta (mismo mensaje) | Sí, con otras credenciales | `routes/auth.routes.js` (`POST /login`) |
| 403 | `{ errorMessage: "No eres Admin" }` | Ruta de solo admin cuando el rol vigente de la cuenta no es `admin` | No | `middlewares/auth.middlewares.js:isAdmin` |
| 404 | `{ errorMessage: "Calle no encontrada" }` | La calle no existe (detalle, editar, borrar, añadir a favoritos, aparcar, liberar, avisos) | No | `routes/calle.routes.js` |
| 400 | `{ errorMessage: "Formato de datos no válido" }` | Id de calle mal formado al añadir a favoritos | No | `routes/calle.routes.js` (`POST /favoritos/:calleId`) |
| 409 | `{ errorMessage: "Retira los coches aparcados antes de borrar la calle." }` | La calle tiene coches aparcados; no se modifica nada | Sí, tras retirar los coches | `routes/calle.routes.js` (`DELETE /:calleId`) |
| 400 | `{ errorMessage: "ocupadosExternos debe ser un número entero mayor o igual que 0" }` | `ocupadosExternos` no es un entero mayor o igual que 0 (número o texto de dígitos) | No | `routes/calle.routes.js` (`POST /`, `PATCH /:calleId`) |
| 400 | `{ errorMessage: "Los ocupados por coches de fuera de la app no pueden superar las plazas totales." }` | Los `ocupadosExternos` resultantes superan los `numAparcamientos` resultantes (igualdad aceptada); no se guarda nada (issues #16, #18) | No, sin corregir los datos | `routes/calle.routes.js` (`POST /`, `PATCH /:calleId`), `models/messages.js` (`EXTERNOS_SUPERAN_PLAZAS_MSG`) |
| 400 | `{ errorMessage: "El trazado debe ser una lista de 2 a 100 puntos [latitud, longitud] válidos" }` | `trazado` no es una lista de 2 a 100 puntos `[latitud, longitud]` numéricos y dentro de rango (`null` o `[]` sí se aceptan: sin trazado); no se guarda nada | No | `routes/calle.routes.js` (`POST /`, `PATCH /:calleId`) |
| 400 | `{ errorMessage: "El tipo de evento debe ser huecos_vistos, habia_sitio o no_habia_sitio" }` | Aviso con otro `tipo`, incluidos `aparcado` y `hueco_libre`, que solo escriben aparcar y liberar | No | `routes/calle.routes.js` (`POST /:calleId/eventos`) |
| 400 | `{ errorMessage: "Indica cuántos huecos viste: ninguno, pocos o varios" }`, `"El valor debe ser ninguno, pocos o varios"` o `"Solo los eventos huecos_vistos llevan valor"` | `valor` que falta, no es válido o sobra (`ValidationError` del modelo `Eventos`) | No | `routes/calle.routes.js` (`POST /:calleId/eventos`), `models/Eventos.model.js` |
| 429 | `{ errorMessage: "Ya has avisado hace poco en esta calle" }` | El mismo usuario envió el mismo `tipo` en la misma calle en los últimos 10 min; no se guarda nada (S14) | Sí, pasados 10 min o con otro tipo | `routes/calle.routes.js` (`POST /:calleId/eventos`, `ESPERA_AVISO_REPETIDO_MIN`), `models/messages.js` (`AVISO_REPETIDO_MSG`) |
| 429 | `{ errorMessage: "Has aparcado y desaparcado demasiadas veces seguidas. Inténtalo de nuevo en unos minutos." }` | Más de 20 movimientos del usuario en 10 min entre aparcar y liberar; no cambia nada. Un admin nunca lo recibe al liberar ([config.md](config.md#límite-de-movimientos-al-aparcar)) | Sí, pasados unos minutos | `routes/calle.routes.js` (`moverConLimite`), `models/messages.js` (`MOVIMIENTOS_MSG`) |
| 400 | `{ errorMessage: "La matrícula debe tener de 4 a 10 letras y números, con al menos un número." }` | La matrícula, ya en mayúsculas y sin espacios ni guiones, no cumple el formato; no se guarda nada (issue #23) | No, sin corregir los datos | `routes/cars.routes.js` (`POST /`, `PATCH /:carId`) |
| 409 | `{ errorMessage: "Ya tienes un coche con esa matrícula." }` | El usuario ya tiene un coche con la misma matrícula normalizada, también si llegan dos altas a la vez (error `11000`); no se guarda nada (issue #23) | No, con otra matrícula | `routes/cars.routes.js` (`POST /`, `PATCH /:carId`) |
| 409 | `{ errorMessage: "Ya tienes 10 coches, el máximo por usuario. Borra uno para añadir otro." }` | El usuario ya tiene 10 coches o más; no se guarda nada, tampoco con altas simultáneas | Sí, tras borrar un coche | `routes/cars.routes.js` (`POST /`) |
| 404 | `{ errorMessage: "Coche no encontrado" }` | El coche no existe o no es del usuario (aparcar, liberar sin ser admin, ver, editar, borrar); al liberar, también un `cocheId` mal formado (también para el admin) | No | `routes/calle.routes.js`, `routes/cars.routes.js` |

Las respuestas de éxito y el resto del contrato están en [Readme.md, "Endpoints de la API"](../../Readme.md#endpoints-de-la-api).

## Errores de arranque

| Señal | Causa | Qué hacer | Se produce en |
|---|---|---|---|
| Sale con código 1 y `No se puede crear el índice único: hay usuarios duplicados (mismo username o email)...` | Base de datos con usuarios repetidos | [Runbook](runbooks/usuarios-duplicados.md) | `db/index.js` (error `11000`), `server.js` |
| Sale con código 1 tras `Error connecting to mongo:` | No se puede conectar a `MONGODB_URI` o crear los índices | Comprobar MongoDB ([local-setup.md](local-setup.md)) | `db/index.js`, `server.js` |
| `No se puede iniciar el servidor: define la variable de entorno TOKEN_SECRET.` | `TOKEN_SECRET` falta o está vacía | [config.md](config.md) | `server.js` |
| `No se puede iniciar el servidor: TOKEN_SECRET debe tener al menos 32 bytes en UTF-8.` | `TOKEN_SECRET` no está vacía pero es demasiado corta | [config.md](config.md) | `server.js` |

## Open questions

Ninguna. El formato de los 404 se unificó en el issue #26.
