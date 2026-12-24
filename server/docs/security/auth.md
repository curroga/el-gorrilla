---
title: Autenticación y autorización
owner: curroga
sources:
  - routes/**
  - middlewares/auth.middlewares.js
  - models/User.model.js
  - error-handling/index.js
verified: 5b04d6c
status: current
---

# Autenticación y autorización

Autenticación con JWT propio (sin proveedor de identidad externo). La decisión y sus consecuencias están en [ADR 0003](../adr/0003-jwt-en-localstorage-con-cabecera-bearer.md); los términos, en el [glosario](../glossary.md); el detalle funcional, en [features/auth](../features/auth/README.md).

```mermaid
sequenceDiagram
    actor U as Usuario
    participant SPA as SPA (navegador)
    participant API
    participant DB as MongoDB
    U->>SPA: username + password
    SPA->>API: POST /api/auth/login
    API->>DB: User.findOne({ username })
    alt usuario no existe o bcrypt.compare falla
        API-->>SPA: 401 Credenciales no validas
    else credenciales correctas
        API->>API: jwt.sign({_id, username, email, role, sessionVersion}, TOKEN_SECRET, HS256, 3h)
        API-->>SPA: 200 { authToken }
        SPA->>SPA: localStorage.setItem("authToken")
        SPA->>API: GET /api/auth/verify + Authorization: Bearer
        API->>API: isAuthenticated: firma HS256 y caducidad
        API->>DB: consultar cuenta por _id y leer role y sessionVersion
        API-->>SPA: 200 payload con el rol vigente
    end
    SPA->>API: petición protegida + Authorization: Bearer
    alt token ausente, mal formado, caducado o con otra firma
        API-->>SPA: 401 Token no valido o no hay token
    else token válido
        API->>DB: consultar cuenta por _id y leer role y sessionVersion
        alt cuenta borrada o contraseña cambiada desde que se emitió el token
            API-->>SPA: 401 Token no valido o no hay token
        else ruta de admin y rol vigente distinto de admin
            API-->>SPA: 403 No eres Admin
        end
    end
```

Código del flujo: `routes/auth.routes.js` (`POST /signup`, `POST /login`, `GET /verify`, `PATCH /password`, `DELETE /me`), `middlewares/auth.middlewares.js` (`isAuthenticated`, `isAdmin`), `error-handling/index.js` (`UnauthorizedError` → 401). En el cliente: [`Login.jsx`](../../../client/src/components/Login.jsx), [`config.service.js`](../../../client/src/services/config.service.js), [`auth.context.js`](../../../client/src/context/auth.context.js).

## Registro y credenciales

| Regla | Dónde |
|---|---|
| `username`, `email` y `password` obligatorios y de tipo texto (un objeto como `{"$gt": ""}` se rechaza con 400). | `routes/auth.routes.js` (`POST /signup`, `POST /login`) |
| Contraseña de al menos 8 caracteres con una minúscula, una mayúscula y un número, al registrarse y al cambiarla. | `routes/auth.routes.js` (`errorDePasswordNueva`) |
| Longitudes máximas: `username` 30 caracteres, `email` 254, contraseña 72 bytes UTF-8 (bcrypt ignora el resto). | `routes/auth.routes.js` (`POST /signup`) |
| 10 registros por IP y hora (creados o `409`; un error inesperado no cuenta); después `429`. | `routes/auth.routes.js` (`POST /signup`), `middlewares/limitador.js` |
| Email con formato válido (`emailRegex`); se guarda en minúsculas. | `routes/auth.routes.js`, `models/User.model.js` |
| `username` y `email` únicos (índices únicos; 409 si ya existen, también en registros simultáneos). | `models/User.model.js`, `routes/auth.routes.js` |
| La contraseña se guarda como hash bcrypt (`genSalt(12)`). | `routes/auth.routes.js` (`hashDePassword`) |
| El registro siempre crea `role: "user"`: el `role` del cuerpo se ignora. | `routes/auth.routes.js` (`POST /signup`, objeto `newUser`) |
| Cambiar la contraseña exige la actual (`403` si no es correcta, nunca `401`: el cliente cierra la sesión con un `401`) y que la nueva sea distinta. | `routes/auth.routes.js` (`PATCH /password`) |
| Borrar la cuenta exige la contraseña y que quede otro administrador (`409`). | `routes/auth.routes.js` (`DELETE /me`) |
| 10 contraseñas incorrectas por usuario en 15 minutos, sumando cambio de contraseña y borrado de la cuenta; después `429`. | `routes/auth.routes.js` (`conPasswordActual`), `middlewares/limitador.js` |
| Si el usuario no existe o la contraseña es incorrecta, el login devuelve el mismo `401`. Para los costes que genera el proyecto (12 en registro y cambio; 10 en el simulador; 4 en las pruebas), hace las mismas comparaciones bcrypt por coste, sustituyendo el hash real por hashes ficticios donde corresponda. | `routes/auth.routes.js` (`POST /login`) |

## Token

| Propiedad | Valor | Dónde |
|---|---|---|
| Algoritmo | HS256 (firma y verificación) | `routes/auth.routes.js`, `middlewares/auth.middlewares.js:validateToken` (`algorithms: ["HS256"]`) |
| Secreto | `TOKEN_SECRET` ([config.md](../operations/config.md)) | ídem |
| Caducidad | 3 h; sin renovación ni revocación al cerrar sesión. Cambiar la contraseña revoca todos los tokens anteriores | `routes/auth.routes.js` (`expiresIn: "3h"`) |
| Payload | `_id`, `username`, `email`, `role` y `sessionVersion` (interno: `GET /verify` no lo devuelve) | `routes/auth.routes.js` |
| Transporte | Solo cabecera `Authorization: Bearer <token>`; otro esquema o ninguna cabecera cuenta como "sin token" | `middlewares/auth.middlewares.js:validateToken` (opción `getToken`) |

## Roles × permisos

Dos roles (`models/User.model.js:userSchema.role`, enum `user` | `admin`). "Propio" = coche con `owner` igual al `_id` del token. La lista completa de rutas está en [Readme.md, "Endpoints de la API"](../../Readme.md#endpoints-de-la-api).

| Permiso | Anónimo | user | admin | Se comprueba en |
|---|---|---|---|---|
| Registrarse, iniciar sesión | ✓ | ✓ | ✓ | `routes/auth.routes.js` (sin middleware) |
| Verificar el token (`GET /api/auth/verify`) | — | ✓ | ✓ | `isAuthenticated` |
| Cambiar la contraseña propia | — | ✓ | ✓ | `routes/auth.routes.js` (`PATCH /password`): `isAuthenticated` y contraseña actual |
| Borrar la cuenta propia y todos sus datos | — | ✓ | ✓ (si queda otro admin) | `routes/auth.routes.js` (`DELETE /me`): `isAuthenticated` y contraseña |
| Borrar cuentas ajenas | — | — | — | No hay endpoint |
| Ver todas las calles y el detalle de una (con sus coches aparcados) | — | ✓ | ✓ | `routes/calle.routes.js` (`GET /`, `GET /:calleId`): `isAuthenticated` |
| Crear, editar (incluidos `ocupadosExternos` y `trazado`) y borrar calles | — | — | ✓ | `routes/calle.routes.js` (`POST /`, `PATCH /:calleId`, `DELETE /:calleId`): `isAuthenticated`, `isAdmin` |
| Ver, añadir y quitar sus favoritos | — | ✓ | ✓ | `routes/calle.routes.js` (`/favoritos`): `isAuthenticated`; opera sobre el `_id` del token |
| Crear coches (con `owner` = usuario del token) | — | ✓ | ✓ | `routes/cars.routes.js` (`POST /`) |
| Listar, ver, editar y borrar coches propios | — | ✓ | ✓ | `routes/cars.routes.js`: filtro `owner: req.payload._id` o comparación `owner.toString() !== req.payload._id` (404 si es ajeno) |
| Ver, editar o borrar coches ajenos | — | — | — | Ídem: el admin tampoco tiene excepción |
| Aparcar o mover un coche propio | — | ✓ | ✓ | `routes/calle.routes.js` (`POST /:calleId/coches/:cocheId`): `Cars.findOneAndUpdate({ _id, owner })` |
| Aparcar un coche ajeno | — | — | — | Ídem (probado: "does not let an admin park another user's car", `tests/calle.test.mjs`) |
| Liberar un coche propio | — | ✓ | ✓ | `routes/calle.routes.js` (`DELETE /:calleId/coches/:cocheId`): `Cars.exists({ _id, owner })` |
| Liberar un coche ajeno o un id de coche que ya no existe | — | — | ✓ | Ídem: rama `req.payload.role !== "admin"` |

Tras validar el JWT, `isAuthenticated` consulta la cuenta en cada petición protegida. Si ya no existe, devuelve el mismo `401` que para un JWT no válido. Si existe, copia su rol vigente a `req.payload.role` antes de autorizar; un permiso retirado deja de funcionar en la siguiente petición, aunque el JWT no haya caducado. Un `role` enviado en el cuerpo o la query se ignora. Las rutas públicas no hacen esta comprobación.

### Cerrar las demás sesiones

Cada cuenta guarda `sessionVersion` (ausente = 0) y cada token lleva el valor que tenía al emitirse. `isAuthenticated` los compara en la misma consulta que lee el rol: si no coinciden, `401`. Cambiar la contraseña guarda el hash e incrementa la versión en una sola escritura, así que todos los tokens anteriores dejan de valer a la vez y la respuesta trae uno nuevo.

- Los tokens emitidos antes de existir `sessionVersion` cuentan como 0: valen hasta que la cuenta cambie su contraseña.
- Un inicio de sesión simultáneo lee la contraseña y la versión del mismo documento: si comprobó la contraseña antigua, su token lleva la versión antigua y ya no vale.
- La escritura exige el hash que se comprobó: de varios cambios simultáneos solo uno responde `200`; los demás, `401`.

## Secretos

- `TOKEN_SECRET` y `MONGODB_URI` se leen de variables de entorno; los scripts `npm start` y `npm run dev` las cargan de `env/.env` (`package.json`), que está fuera de git (`.gitignore`: `.env`). Detalle en [config.md](../operations/config.md).
- En tests, `tests/setup.mjs` fija un `TOKEN_SECRET` de prueba propio.
- Quién puede leer los secretos fuera de local y cómo se rotan: TBD (owner: curroga). Rotar `TOKEN_SECRET` invalida todos los tokens emitidos.

> Inferred: la última frase se deduce de que la verificación usa el mismo secreto que la firma (`isAuthenticated`); no hay rotación implementada.

## Open questions

- ¿Cómo se da el rol `admin` a una persona? No hay endpoint para ello. (owner: curroga)
- ¿Dónde se guardará `TOKEN_SECRET` en producción y cada cuánto se rota? (owner: curroga)
- ¿Son aceptables 3 h de sesión sin revocación al cerrar sesión? (owner: curroga)
