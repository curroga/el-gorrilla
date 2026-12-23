---
title: Autenticación — visión general
owner: curroga
sources:
  - routes/auth.routes.js
  - middlewares/auth.middlewares.js
  - models/User.model.js
  - error-handling/index.js
verified: 5b04d6c
status: current
---

# Autenticación

Registro de usuarios, inicio de sesión con [token JWT](../../glossary.md) y verificación del token. Los middlewares `isAuthenticated` e `isAdmin` protegen el resto de rutas de la API (calles, coches, aparcamiento).

Casos de uso:

- Registrarse con `username`, `email` y `password` (`routes/auth.routes.js:POST /signup`).
- Iniciar sesión con `username` y `password` y recibir un `authToken` (`routes/auth.routes.js:POST /login`).
- Cambiar la contraseña propia, que cierra las demás sesiones, y recibir un token nuevo (`routes/auth.routes.js:PATCH /password`).
- Borrar la cuenta propia con sus coches y eventos (`routes/auth.routes.js:DELETE /me`).
- Comprobar que el token sigue siendo válido y la cuenta existe, y obtener el payload con el rol vigente (`routes/auth.routes.js:GET /verify`).
- Restringir rutas a usuarios autenticados o a administradores (`middlewares/auth.middlewares.js:isAuthenticated`, `isAdmin`).

Usuarios: cualquier visitante (registro e inicio de sesión) y el cliente web, que guarda el token y lo envía en cada petición.

Dónde guarda el cliente el token se decide en el [ADR 0003](../../adr/0003-jwt-en-localstorage-con-cabecera-bearer.md); el servidor no lo condiciona, solo lee la cabecera `Authorization: Bearer <token>` (`middlewares/auth.middlewares.js:validateToken`, opción `getToken`).

Los endpoints y sus códigos de respuesta están en [Endpoints de la API](../../../Readme.md#endpoints-de-la-api); aquí no se repiten.

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    client["Cliente web (externo)"]
    subgraph api["Contenedor API (Express)"]
        router["auth.routes.js<br/>signup / login / verify / password / me"]
        isAuth["isAuthenticated<br/>(express-jwt, HS256)"]
        isAdmin["isAdmin"]
        errh["error-handling/index.js"]
        user["User model (Mongoose)"]
        bcrypt["bcryptjs"]
        jwt["jsonwebtoken"]
        other["calle.routes.js / cars.routes.js"]
    end
    db[("MongoDB: colección users")]
    client -->|"HTTP JSON"| router
    client -->|"Authorization: Bearer"| isAuth
    router --> user --> db
    router --> bcrypt
    router -->|"firma el token"| jwt
    router -->|"GET /verify"| isAuth
    isAuth -->|"busca la cuenta y lee role"| user
    isAuth -->|"req.payload"| other
    isAuth -->|"UnauthorizedError"| errh
    other --> isAdmin
```

| Componente | Responsabilidad | Código |
|---|---|---|
| Rutas de autenticación | Validan la entrada, crean el usuario con contraseña cifrada, emiten el token y devuelven el payload | `routes/auth.routes.js` |
| `isAuthenticated` | Verifica el JWT de `Authorization: Bearer`, comprueba que la cuenta existe y pone su rol vigente en `req.payload.role` antes de continuar | `middlewares/auth.middlewares.js:isAuthenticated` |
| `isAdmin` | Responde `403 {"errorMessage":"No eres Admin"}` si `req.payload.role !== "admin"` | `middlewares/auth.middlewares.js:isAdmin` |
| Manejador de errores | Convierte `UnauthorizedError` en `401 {"errorMessage":"Token no valido o no hay token"}` | `error-handling/index.js` |
| Modelo `User` | Esquema e índices únicos de `username` y `email` | `models/User.model.js` |
| Preparación de la base de datos | Crea los índices (`User.init()`) antes de que el servidor escuche | `db/index.js:ready`, `server.js` |

## Reglas que fija el código

- El registro siempre crea usuarios con `role: "user"`: el `role` que envía el cliente se ignora (`routes/auth.routes.js:POST /signup`, test `tests/auth.test.mjs` "ignores a role sent by the client"). No hay ningún endpoint que cree administradores.
- Contraseña: mínimo 8 caracteres, al menos una minúscula, una mayúscula y un dígito (`errorDePasswordNueva` en `routes/auth.routes.js`), al registrarse y al cambiarla. Se guarda el hash de bcrypt con `genSalt(12)`.
- Longitudes máximas al registrarse: `username` 30 caracteres (sin contar los espacios de los extremos, que no se guardan), `email` 254 y contraseña 72 bytes en UTF-8, los que usa bcrypt. El login no las comprueba: las cuentas anteriores siguen entrando.
- Registro limitado a 10 intentos por IP y hora: cuentan los creados y los `409`, no los errores inesperados ([detalles](../../operations/config.md#límite-de-registros)).
- Solo se aceptan textos en `username`, `email` y `password`: un objeto (p. ej. `{"$gt": ""}`) responde `400 "Formato de datos no válido"` para que no llegue a la consulta como filtro (signup y login).
- El único administrador no puede borrar su cuenta (`409`), tampoco si dos administradores se borran a la vez.
- El login devuelve el mismo `401 "Credenciales no validas"` para usuario inexistente y contraseña incorrecta.
- El token se firma con `HS256`, caduca a las `3h` (`expiresIn: "3h"`) y su payload es `_id`, `username`, `email`, `role` y `sessionVersion` (`routes/auth.routes.js:crearToken`). `jsonwebtoken` añade `iat` y `exp`.
- En cada petición privada se consulta la cuenta tras validar el JWT. Una cuenta borrada recibe `401 {"errorMessage":"Token no valido o no hay token"}` incluso si el token no ha caducado. También un token emitido antes de cambiar la contraseña ([detalles](../../security/auth.md#cerrar-las-demás-sesiones)).
- `isAdmin` y las demás comprobaciones de permisos usan el `role` vigente de la cuenta, no el del token, de la query ni del body. Si se retira un permiso, se aplica en la siguiente petición privada.

## Depende de / lo usan

- Usa: MongoDB (colección `users`), `bcryptjs`, `jsonwebtoken`, `express-jwt`, la variable de entorno `TOKEN_SECRET` (ver [configuración](../../operations/config.md)).
- Lo usan: [calles](../calles/README.md), [coches](../coches/README.md) y [aparcamiento](../aparcamiento/README.md) a través de `isAuthenticated` / `isAdmin` y `req.payload._id`.
- Visión de seguridad del sistema: [security/auth.md](../../security/auth.md).

## Documentos de esta funcionalidad

- [Modelo de datos](data.md): entidad `User`.
- [Flujos](flows.md): registro, inicio de sesión, petición protegida, cambio de contraseña y borrado de la cuenta.
- No hay `states.md`: `User` no tiene campo de estado ni ciclo de vida (solo `role`, fijado al registrarse y sin endpoint que lo cambie).

## Hallazgos

- `F-AUTH-2`: la expresión de email `/^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$/` limita el último dominio a 2–4 caracteres, así que rechaza direcciones válidas como `@ejemplo.online` (`routes/auth.routes.js:POST /signup`).
- `F-AUTH-3`: `username` se guarda con `trim` (`models/User.model.js`), pero el login busca el texto tal cual llega (`User.findOne({ username })`): un `username` con espacios en los extremos no inicia sesión.

## Open questions

- ¿Cómo se crean los administradores? No hay endpoint; ¿es un cambio manual en MongoDB? (owner: curroga)
- ¿Es intencionada la caducidad de `3h` sin token de refresco? (owner: curroga)

## Ver también

[Datos](data.md) · [Flujos](flows.md) · [Glosario](../../glossary.md) · [ADR 0003](../../adr/0003-jwt-en-localstorage-con-cabecera-bearer.md) · [Errores](../../operations/errors.md)
