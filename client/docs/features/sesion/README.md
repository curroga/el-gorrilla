---
title: Sesión (UI)
owner: curroga
sources:
  - src/context/auth.context.js
  - src/components/IsPrivate.jsx
  - src/components/Login.jsx
  - src/components/Navbar.jsx
  - src/pages/Home.jsx
  - src/pages/Signup.jsx
  - src/pages/Profile.jsx
  - src/services/auth.service.js
  - src/services/config.service.js
verified: 580de48
status: current
---

# Sesión (UI)

Registro, login, logout, protección de rutas privadas y página de perfil. La parte del servidor (JWT, roles, `/api/auth`) está en [auth del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/auth/README.md) y en [security/auth.md del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/security/auth.md).

- Un visitante se registra con usuario, email y contraseña (`/signup`).
- Un usuario inicia sesión con usuario y contraseña (`/`) y llega a su perfil.
- La barra de navegación cambia según haya sesión y permite cerrarla.
- Las rutas privadas redirigen a `/` si no hay sesión.
- El perfil muestra saludo, rol, contadores y pestañas de calles favoritas y vehículos.

## Pantallas

| Ruta | Pantalla | Pública | Llamadas a la API | Código |
|---|---|---|---|---|
| `/` | Home con el formulario de login | sí | `POST /auth/login` | `src/pages/Home.jsx`, `src/components/Login.jsx:handleLogin` |
| `/signup` | Registro | sí | `POST /auth/signup` | `src/pages/Signup.jsx:handleSignup` |
| `/profile` | Perfil | no | `GET /calle/favoritos`, `GET /car` (contadores); además las de `ListaFavoritos` y `CarList` | `src/pages/Profile.jsx:Profile` |
| todas | Barra de navegación | — | ninguna directa; el logout llama a `authenticaUser` → `GET /auth/verify` | `src/components/Navbar.jsx:handleLogout` |
| todas | Validación de sesión al arrancar | — | `GET /auth/verify` | `src/context/auth.context.js:authenticaUser` |

Las rutas son relativas a `baseURL` (`.../api`), ver [configuración](../../operations/config.md). El contrato de cada endpoint está en el [Readme del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/Readme.md#endpoints-de-la-api).

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    subgraph spa["SPA React"]
        ctx["AuthWrapper / AuthContext"]
        priv["IsPrivate"]
        nav["Navbar"]
        login["Login (en Home)"]
        signup["Signup"]
        profile["Profile"]
        svc["auth.service"]
        axios["config.service"]
    end
    ls[("localStorage authToken")]
    api["API /api/auth (externo)"]

    ctx -->|"verifyService"| svc
    login -->|"loginService"| svc
    signup -->|"signupService"| svc
    login -->|"setItem"| ls
    nav -->|"removeItem"| ls
    login -->|"authenticaUser"| ctx
    nav -->|"authenticaUser"| ctx
    priv -->|"isLoggedIn"| ctx
    profile -->|"user, isAdminIn"| ctx
    svc --> axios
    axios -->|"getItem"| ls
    axios -->|"Bearer token"| api
```

| Componente | Responsabilidad | Código |
|---|---|---|
| `AuthWrapper` | Guarda `isLoggedIn`, `isAdminIn`, `user` e `isFetching`; `authenticaUser` llama a `verifyService` y fija `isAdminIn` si `response.data.role === "admin"`. Mientras `isFetching` es `true` pinta un `ClimbingBoxLoader` en lugar de la app. | `src/context/auth.context.js:AuthWrapper` |
| `IsPrivate` | Renderiza sus hijos si `isLoggedIn === true`; si no, `<Navigate to="/" />`. | `src/components/IsPrivate.jsx` |
| `Login` | Envía `{ username, password }`; guarda `response.data.authToken` en `localStorage`, llama a `authenticaUser` y navega a `/profile`. | `src/components/Login.jsx:handleLogin` |
| `Signup` | Envía `{ username, email, password }` y navega a `/login`. | `src/pages/Signup.jsx:handleSignup` |
| `Navbar` | Con sesión: enlaces a Perfil, Calles y Vehículos, inicial y nombre de `user.username`, botón «Salir». Sin sesión: Inicio y Registro. | `src/components/Navbar.jsx:Navbar` |
| `Profile` | Saludo según la hora («Buenos días» antes de las 12, «Buenas tardes» antes de las 20, `getGreeting`), fecha en `es-ES`, rol (Administrador / Usuario según `isAdminIn`), contadores de favoritos y coches, pestañas con `ListaFavoritos` y `CarList`. Refresca la hora cada 60 000 ms. | `src/pages/Profile.jsx` |
| `config.service` | Añade `authorization: Bearer <authToken>` a cada petición si hay token. | `src/services/config.service.js` |

El flag `isAdminIn` solo cambia la UI (botones de administración en [calles](../calles/README.md)); la autorización real la hace el servidor.

## Depende de / lo usan

- Usa: API `/api/auth`, `localStorage`.
- Lo usan: todas las pantallas privadas (vía `IsPrivate`) y las que leen `AuthContext` (`CallesList`, `CallesDetails`, `MapViewDetails`, `ListaFavoritos`, `Profile`, `Navbar`).

## Ver también

[Flujos](flows.md) · [Estados](states.md) · [Componentes del cliente](../../architecture/components.md) · [Errores en la UI](../../operations/errors.md) · Decisión de guardar el JWT en `localStorage`: [ADR del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/adr/)

## Hallazgos

- `Signup` navega a `/login` tras registrarse (`src/pages/Signup.jsx:handleSignup`), pero `App` no define esa ruta (`src/App.js`): el usuario ve `NotFound`. El login está en `/`.
- `/` sigue siendo accesible con sesión iniciada y muestra el formulario de login (`src/App.js`, `src/pages/Home.jsx`); ver el hallazgo de `isAdminIn` en [estados](states.md).
- `authenticaUser` escribe la respuesta de `/auth/verify` con `console.log` en cada validación (`src/context/auth.context.js:24`).
- Los datos de la pestaña «favoritos» del perfil se piden dos veces: `Profile.fetchStats` y `ListaFavoritos.getData` llaman ambos a `GET /calle/favoritos`; lo mismo con `GET /car` (`Profile.fetchStats` y `CarList.getData`).
