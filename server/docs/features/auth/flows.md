---
title: Autenticación — flujos
owner: curroga
sources:
  - routes/auth.routes.js
  - middlewares/auth.middlewares.js
  - error-handling/index.js
  - models/User.model.js
verified: 5b04d6c
status: current
---

# Flujos de autenticación

Los cuerpos de respuesta citados son los exactos del código y de los tests (`tests/auth.test.mjs`). La lista de endpoints está en [Endpoints de la API](../../../Readme.md#endpoints-de-la-api).

## Registro (`POST /api/auth/signup`)

```mermaid
sequenceDiagram
    autonumber
    actor V as Visitante
    participant R as auth.routes.js signup
    participant B as bcryptjs
    participant DB as MongoDB users
    V->>R: POST /api/auth/signup {username, email, password}
    alt falta un campo
        R-->>V: 400 "Debe llenar todos los campos"
    else algún campo no es texto
        R-->>V: 400 "Formato de datos no válido"
    else contraseña débil, email mal formado o longitud máxima superada
        R-->>V: 400 mensaje de la validación
    else 10 registros (creados o 409) de esta IP en la última hora
        R-->>V: 429 "Demasiados registros desde esta conexión. Inténtalo de nuevo más tarde."
    else datos válidos
        R->>DB: findOne($or username / email)
        alt ya existe
            R-->>V: 409 "El nombre de usuario o el email ya están en uso."
        else no existe
            R->>B: genSalt(12) + hash(password)
            R->>DB: create {username, email, password: hash}
            alt registro simultáneo: índice único (error 11000)
                DB-->>R: E11000
                R-->>V: 409 mismo mensaje
            else creado (role por defecto "user")
                R-->>V: 201 "Usuario registrado correctamente"
            end
        end
    end
```

- El login busca el `username` recortado: el esquema tiene `trim` y Mongoose lo aplica también a la consulta, así que `" pepe"` entra como `pepe` (test "trims the username").
- El `role` del body se ignora (`routes/auth.routes.js:POST /signup` solo pasa `username`, `email`, `password`).
- La comprobación previa (`findOne`) no basta ante dos registros a la vez; el índice único resuelve la carrera (tests "two simultaneous signups with the same username" y "parallel signups with the same email (any case)").
- Cualquier otro error va a `next(error)` y el manejador central responde `500` (`error-handling/index.js`); ese intento no cuenta para el límite por IP.

## Inicio de sesión (`POST /api/auth/login`)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant R as auth.routes.js login
    participant DB as MongoDB users
    participant J as jsonwebtoken
    U->>R: POST /api/auth/login {username, password}
    alt falta un campo
        R-->>U: 400 "Debe llenar todos los campos"
    else algún campo no es texto
        R-->>U: 400 "Formato de datos no válido"
    else
        R->>DB: findOne({username})
        alt no existe o bcrypt.compare falla
            R-->>U: 401 "Credenciales no validas"
        else credenciales correctas
            R->>J: sign({_id, username, email, role, sessionVersion}, TOKEN_SECRET, HS256, 3h)
            R-->>U: 200 {authToken}
        end
    end
```

El handler no tiene `try/catch`: un fallo de la base de datos lo recoge Express 5 y lo envía al manejador central, que responde `500` (`error-handling/index.js`). Tras 10 fallos por IP en 15 minutos responde `429` ([config.md](../../operations/config.md#límite-de-inicio-de-sesión-demo)).

## Petición protegida (`isAuthenticated` + `isAdmin`)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant M as isAuthenticated
    participant DB as MongoDB users
    participant A as isAdmin
    participant H as Handler de la ruta
    participant E as error-handling
    U->>M: Authorization: Bearer token
    alt sin cabecera, tipo distinto de Bearer, firma o caducidad inválidas
        M->>E: UnauthorizedError
        E-->>U: 401 "Token no valido o no hay token"
    else token válido
        M->>DB: User.findById(req.payload._id).select("role +sessionVersion")
        alt cuenta borrada o sessionVersion distinta de la del token
            M->>E: UnauthorizedError
            E-->>U: 401 "Token no valido o no hay token"
        else cuenta existente
            M->>M: req.payload.role = rol vigente
            alt ruta solo admin
                M->>A: next()
                alt rol vigente distinto de "admin"
                    A-->>U: 403 "No eres Admin"
                else rol vigente admin
                    A->>H: next()
                    H-->>U: respuesta de la ruta
                end
            else ruta sin isAdmin
                M->>H: next() con req.payload
                H-->>U: respuesta de la ruta
            end
        end
    end
```

`GET /api/auth/verify` es este mismo flujo sin `isAdmin`: el handler responde `200` con `req.payload`, con el mismo formato (incluye `iat` y `exp`, pero no `sessionVersion`) y el `role` vigente. Si la cuenta ya no existe, ninguna ruta protegida llega a su handler, incluidos los endpoints de favoritos.

## Cambiar la contraseña (`PATCH /api/auth/password`)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant R as auth.routes.js password
    participant DB as MongoDB users
    U->>R: PATCH {passwordActual, passwordNueva} + Bearer token
    alt falta algo, no es texto, la nueva no cumple las reglas o es igual a la actual
        R-->>U: 400 mensaje de la validación
    else 10 fallos del usuario en 15 minutos
        R-->>U: 429 "Demasiados intentos con la contraseña. Inténtalo de nuevo más tarde."
    else
        R->>DB: findById + sessionVersion
        alt bcrypt.compare falla
            R-->>U: 403 "La contraseña actual no es correcta"
        else correcta
            R->>DB: findOneAndUpdate({_id, password: hash comprobado}, hash nuevo, $inc sessionVersion)
            alt otro cambio simultáneo ganó
                R-->>U: 401 "Token no valido o no hay token"
            else
                R-->>U: 200 {authToken} (los tokens anteriores reciben 401)
            end
        end
    end
```

Por qué ningún token anterior sobrevive: [auth.md](../../security/auth.md#cerrar-las-demás-sesiones).

## Borrar la cuenta (`DELETE /api/auth/me`)

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant R as auth.routes.js me
    participant T as Transacción
    participant DB as MongoDB
    U->>R: DELETE {password} + Bearer token
    alt falta la contraseña o no es texto
        R-->>U: 400 mensaje de la validación
    else 10 fallos del usuario en 15 minutos (compartidos con el cambio de contraseña)
        R-->>U: 429 "Demasiados intentos con la contraseña. Inténtalo de nuevo más tarde."
    else bcrypt.compare falla
        R-->>U: 403 "La contraseña actual no es correcta"
    else correcta
        R->>T: transaction(session)
        T->>DB: users: leer {_id, password: hash comprobado}
        opt es administrador
            T->>DB: users: escribir otro administrador ($inc carsVersion)
        end
        alt la cuenta ya no existe o cambió su contraseña
            R-->>U: 401 "Token no valido o no hay token"
        else no hay otro administrador
            R-->>U: 409 "Eres el único administrador: nombra a otro antes de borrar tu cuenta"
        else
            T->>DB: borrar usuario y coches, sacarlos de las calles y borrar sus eventos
            R-->>U: 200 {message: "Cuenta borrada"}
        end
    end
```

- Se borra todo o nada. Los datos de otros usuarios no cambian; las plazas quedan libres sin escribir ningún `hueco_libre`.
- **Operaciones simultáneas del mismo usuario.** Aparcar, liberar, crear un coche y avisar incrementan `User.carsVersion` al empezar su transacción (`usarCuentaPropia`), y añadir un favorito escribe el propio usuario. Como el borrado elimina ese mismo documento, MongoDB detecta el choque y repite una de las dos transacciones: o la operación termina antes, y el borrado ve y elimina lo que guardó, o ve que la cuenta ya no existe, responde `401` y no guarda nada.
- **Siempre queda un administrador.** Quien se borra escribe a otro administrador en su transacción. Si ese otro se está borrando a la vez, chocan: uno se repite, ve que está solo y recibe `409`.
- Tests: `tests/borrar-cuenta.test.mjs`.

## Reintentos e idempotencia

- Registro: no idempotente; repetirlo responde `409`.
- Login: cada llamada emite un token nuevo. Emitir otro token no revoca los anteriores; las peticiones protegidas con cualquiera de ellos requieren una cuenta existente y usan sus permisos vigentes.
- Cambio de contraseña: no idempotente; repetirlo con el token anterior responde `401`.
- Borrado de la cuenta: repetirlo responde `401`, porque la cuenta ya no existe.
