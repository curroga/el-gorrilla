---
title: Sesión (UI) — flujos
owner: curroga
sources:
  - src/context/auth.context.js
  - src/components/IsPrivate.jsx
  - src/components/Login.jsx
  - src/components/Navbar.jsx
  - src/pages/Signup.jsx
  - src/services/auth.service.js
  - src/services/config.service.js
verified: 580de48
status: current
---

# Flujos de sesión

Los flujos del lado del servidor (emisión y verificación del JWT) están en los [flujos de auth del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/auth/README.md).

## Arranque de la app y acceso a una ruta privada

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant W as AuthWrapper
    participant P as IsPrivate
    participant AX as config.service
    participant LS as localStorage
    participant API
    U->>W: abre la SPA (cualquier ruta)
    W->>W: isFetching = true, pinta spinner
    W->>AX: verifyService()
    AX->>LS: getItem authToken
    AX->>API: GET /auth/verify (Bearer si hay token)
    alt token válido
        API-->>AX: 200 payload con role
        AX-->>W: response.data
        W->>W: isLoggedIn = true, user = payload, isAdminIn si role es admin
    else sin token, inválido o error de red
        API-->>AX: error
        AX-->>W: excepción
        W->>W: isLoggedIn = false, isAdminIn = false, user = null
    end
    W->>W: isFetching = false, renderiza App
    W->>P: ruta privada
    alt isLoggedIn
        P-->>U: página solicitada
    else sin sesión
        P-->>U: Navigate a /
    end
```

Código: `src/context/auth.context.js:authenticaUser`, `src/components/IsPrivate.jsx`, `src/services/config.service.js` (interceptor). No hay reintentos ni timeout configurado en la instancia Axios.

## Login

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant L as Login
    participant W as AuthWrapper
    participant LS as localStorage
    participant API
    U->>L: envía usuario y contraseña
    L->>API: POST /auth/login
    alt 200
        API-->>L: authToken
        L->>LS: setItem authToken
        L->>W: authenticaUser() sin await
        L->>L: navigate /profile
        W->>W: isFetching = true, spinner
        W->>API: GET /auth/verify
        API-->>W: 200 payload
        W->>W: isLoggedIn = true, isFetching = false
        W-->>U: Profile
    else 400 o 401
        API-->>L: errorMessage
        L-->>U: muestra errorMessage
    else otro estado o error de red
        L-->>U: navigate /error
    end
```

Código: `src/components/Login.jsx:handleLogin`.

> Inferred: llamar a `authenticaUser()` sin `await` y navegar a `/profile` funciona porque `AuthWrapper` sustituye la app por el spinner mientras `isFetching` es `true`, así que `IsPrivate` no evalúa `/profile` hasta que la verificación termina.

## Logout

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant N as Navbar
    participant W as AuthWrapper
    participant LS as localStorage
    participant API
    U->>N: pulsa Salir
    N->>LS: removeItem authToken
    N->>W: authenticaUser()
    W->>API: GET /auth/verify sin token
    API-->>W: error
    W->>W: isLoggedIn = false, user = null
    W-->>U: la ruta privada actual redirige a /
```

Código: `src/components/Navbar.jsx:handleLogout`. El logout no llama a ningún endpoint de cierre de sesión: el token sigue siendo válido en el servidor hasta que caduque.

## Registro

```mermaid
sequenceDiagram
    autonumber
    actor U as Visitante
    participant S as Signup
    participant API
    U->>S: envía usuario, email y contraseña
    S->>API: POST /auth/signup
    alt 2xx
        API-->>S: ok
        S-->>U: navigate /login, ruta inexistente, NotFound
    else 400
        API-->>S: errorMessage
        S-->>U: muestra errorMessage
    else 409 u otro error
        S-->>U: navigate /error
    end
```

Código: `src/pages/Signup.jsx:handleSignup`. Ver hallazgos en el [README](README.md) y en [errores](../../operations/errors.md).
