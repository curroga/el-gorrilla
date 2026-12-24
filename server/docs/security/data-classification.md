---
title: Clasificación de datos
owner: curroga
sources:
  - models/**
  - routes/**
  - config/index.js
  - error-handling/index.js
  - docker-compose.yml
verified: 5b04d6c
status: current
---

# Clasificación de datos

Clases: público · interno · personal (PII) · restringido (credenciales). Las colecciones están en [Readme.md, "Modelos de Datos"](../../Readme.md#modelos-de-datos); los permisos, en [auth.md](auth.md).

| Dato | Clase | Dónde vive | Quién puede leerlo (vía API) | Cifrado en reposo / en tránsito | Retención |
|---|---|---|---|---|---|
| Contraseña | restringido | `users.password`, solo como hash bcrypt (`routes/auth.routes.js`, `POST /signup`) | Nadie: ninguna ruta devuelve usuarios | hash bcrypt / TBD | Hasta borrar la cuenta |
| `TOKEN_SECRET` | restringido | Variable de entorno, cargada de `env/.env` (`package.json`) | Nadie | — / — | — |
| Token JWT (`authToken`) | restringido | `localStorage` del navegador ([ADR 0003](../adr/0003-jwt-en-localstorage-con-cabecera-bearer.md)); no se guarda en el servidor | El propio usuario y cualquier script del origen del cliente | No / TBD | Hasta 3 h (`expiresIn`) o hasta cerrar sesión |
| `MONGODB_URI` (puede llevar credenciales) | restringido | Variable de entorno (`db/uri.js`) | Nadie | — / — | — |
| Email | personal | `users.email`; también dentro del payload del token (`routes/auth.routes.js`, `POST /login`) | El propio usuario (`GET /api/auth/verify`) | TBD / TBD | Hasta borrar la cuenta |
| `username` | personal | `users.username`; payload del token | El propio usuario | TBD / TBD | Hasta borrar la cuenta |
| Matrícula, modelo, color del coche | personal | `cars` | El dueño (`/api/car` y [lecturas privadas de calles](../../Readme.md#calles-apicalle)); para coches ajenos aparcados, solo el admin vigente puede leer modelo, color y matrícula parcial | TBD / TBD | Hasta borrar el coche o la cuenta |
| Dónde está aparcado un coche | personal | `calles.coches` | El dueño; el admin vigente ve el id de retirada y los datos parciales del coche, no su dueño | TBD / TBD | Hasta liberar o borrar el coche, o borrar la cuenta |
| Eventos (`eventos`: calle, tipo, usuario, fecha) | personal | `eventos` ([aparcamiento/data.md](../features/aparcamiento/data.md)); historial de dónde y cuándo aparca o avisa cada usuario | Nadie: ninguna ruta los lista. `POST /api/calle/:calleId/eventos` devuelve el evento creado sin `usuario`; `GET /api/calle/publico` solo publica el **agregado** por calle (abajo) | TBD / TBD | Hasta borrar la cuenta; sin otro límite (TBD, owner: curroga) |
| Disponibilidad agregada (`disponibilidad`, `historico`) | **público** | Se calcula al leer a partir de `eventos` (`services/disponibilidad.js`); no se guarda | **Cualquiera, sin login**: `GET /api/calle/publico` | — / TBD | — |
| `owner` del coche (id de usuario) | interno | `cars.owner` | Solo el propio dueño | TBD / TBD | — |
| Favoritos | personal | `users.favoritos` | El propio usuario (`GET /api/calle/favoritos`) | TBD / TBD | Hasta borrar la cuenta |
| `role` | interno | `users.role`; payload del token | El propio usuario | TBD / TBD | — |
| Calles: `_id`, `name`, `positionMarker`, `trazado` | **público** | `calles` | **Cualquiera, sin login** (`GET /api/calle/publico`) | TBD / TBD | Hasta que un admin la borra |
| Calles: `numAparcamientos`, `ocupadosExternos`, `numOcupados`/`numLibres` | interno | `calles` | Cualquier usuario autenticado vía lecturas privadas de calles; **nunca** el endpoint público | TBD / TBD | Hasta que un admin la borra |
| `parkVersion` | interno | `cars.parkVersion` | Nadie (`select: false`, `models/Cars.models.js`) | — | — |
| `sessionVersion`, `carsVersion` | interno | `users`; `sessionVersion` también en el token | Nadie (`select: false`); quien tenga el token puede decodificar su `sessionVersion`, un contador sin otro uso | — | Hasta borrar la cuenta |
| Logs de peticiones y errores | interno | Salida estándar: `morgan("dev")` (`config/index.js`) y `console.error("ERROR", ...)` con método, ruta, nombre, código y campos del error, sin valores enviados ni mensajes ([errors.md](../operations/errors.md#registro-de-errores)) | Quien tenga acceso a la consola del servidor | — | TBD (owner: curroga) |

## Qué es público (S7)

`GET /api/calle/publico` no pide token e ignora la cabecera `Authorization`. Devuelve **solo** `[{_id, name, positionMarker, disponibilidad, historico, trazado?}]` (`trazado`, la línea de la calle en el mapa, solo en las calles que lo tienen):

- `disponibilidad`: el nivel (`1`, `1b`, `2`, `3`), con `minutos` desde el último aviso, el `valor` de `huecos_vistos` o la categoría y el número de `llegadas` de la franja.
- `historico`: `{categoria, llegadas}` o `null`.

Nunca devuelve coches (matrícula, modelo, color), `owner`, usuarios ni ids de usuario, `ocupadosExternos`, `numAparcamientos`, `numOcupados`/`numLibres` ni favoritos. `tests/publico.test.mjs` comprueba el conjunto **exacto** de claves de cada calle (una clave nueva hace fallar el test) y que no aparecen la matrícula, el id del coche, el id ni el nombre del usuario.

> Inferred: `minutos` de un `hueco_libre` revela que alguien liberó un coche en esa calle hace N minutos, sin decir quién. En una calle con pocos vecinos podría relacionarse con una persona concreta; es la información que el producto quiere mostrar (propuesta §3).

En local, MongoDB no tiene usuario ni contraseña y solo escucha en `127.0.0.1:27017` (`docker-compose.yml`).

> Inferred: el cifrado en tránsito y en reposo dependerá del hosting de la API y de la base de datos, que no existe todavía ([deployment.md](../architecture/deployment.md)); en local la API sirve HTTP sin TLS (`server.js` usa `app.listen`).

## Open questions

- ¿Cuánto tiempo se conservan los datos personales de una cuenta inactiva? El usuario puede borrar la suya con `DELETE /api/auth/me`. (owner: curroga)
- ¿Qué cifrado en reposo y en tránsito tendrá producción? (owner: curroga)
