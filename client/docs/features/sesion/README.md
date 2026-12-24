---
title: Sesión (UI)
owner: curroga
sources:
  - src/context/auth.context.js
  - src/components/IsPrivate.jsx
  - src/components/Login.jsx
  - src/App.js
  - src/components/shell/AppShell.jsx
  - src/components/CuentaNecesaria.jsx
  - src/pages/Mapa.jsx
  - src/utils/volverA.js
  - src/pages/Signup.jsx
  - src/pages/Profile.jsx
  - src/components/profile/TuCuenta.jsx
  - src/services/auth.service.js
  - src/services/config.service.js
status: current
---

# Sesión (UI)

Registro, login, logout, protección de rutas privadas y página de perfil. La parte del servidor (JWT, roles, `/api/auth`) está en [auth del servidor](../../../../server/docs/features/auth/README.md) y en [security/auth.md del servidor](../../../../server/docs/security/auth.md).

La pestaña **Mapa** abre `/` con o sin sesión. La portada muestra el [mapa público](../mapa/flujo.md). **Mis coches** y **Perfil** llevan a `/cars` y `/profile`; si falta la sesión, se pide entrar y se conserva la ruta solicitada; mientras tanto queda marcada la pestaña que se pidió.

La marca vuelve a la portada. Sin sesión, la cabecera ofrece «Entrar» y el menú añade «Crear cuenta». Con sesión, el menú muestra el usuario y «Salir»; solo los administradores ven «Gestionar calles» (`/calles`). El enlace no sustituye la autorización del servidor. [Menú › Tema](../../architecture/estilos-y-temas.md) está disponible para todos.

## Pantallas

| Ruta | Pantalla | Pública | Llamadas a la API | Código |
|---|---|---|---|---|
| `/` | Portada pública | sí | ninguna de sesión; ver [mapa](../mapa/flujo.md) | `src/pages/Mapa.jsx` |
| `/login` | Entrar | sí | `POST /auth/login` | `src/components/Login.jsx` |
| `/signup` | Crear cuenta y entrar | sí | `POST /auth/signup`, después `POST /auth/login` | `src/pages/Signup.jsx` |
| `/profile` | Perfil | no | `GET /calle/favoritos`, `GET /car` (contadores); además las de `ListaFavoritos` y `CarList` | `src/pages/Profile.jsx:Profile` |
| `/profile` | [Tu cuenta](../perfil/README.md#tu-cuenta) | no | `PATCH /auth/password`, `DELETE /auth/me` | `src/components/profile/TuCuenta.jsx` |
| todas | Barra de navegación | — | ninguna directa; el logout llama a `authenticaUser` → `GET /auth/verify` | `src/components/shell/AppShell.jsx:handleLogout` |
| todas | Validación de sesión al arrancar | — | `GET /auth/verify` | `src/context/auth.context.js:authenticaUser` |

Las rutas son relativas a `baseURL` (`.../api`), ver [configuración](../../operations/config.md). El contrato de cada endpoint está en el [Readme del servidor](../../../../server/Readme.md#endpoints-de-la-api).

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    subgraph spa["SPA React"]
        ctx["AuthWrapper / AuthContext"]
        priv["IsPrivate"]
        nav["AppShell"]
        login["Login"]
        signup["Signup"]
        profile["Profile"]
        svc["auth.service"]
        axios["config.service"]
    end
    ls[("localStorage authToken")]
    api["API /api/auth (externo)"]

    ctx -->|"verifyService"| svc
    login -->|"loginService"| svc
    signup -->|"signupService y loginService"| svc
    signup -->|"setItem"| ls
    signup -->|"authenticaUser"| ctx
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
| `AuthWrapper` | Guarda `isLoggedIn`, `isAdminIn`, `user` e `isFetching`; `authenticaUser` llama a `verifyService` y fija `isAdminIn` si `response.data.role === "admin"`. Mientras `isFetching` es `true` pinta la marca y «Comprobando tu sesión…» en lugar de la app. | `src/context/auth.context.js:AuthWrapper` |
| `IsPrivate` | Exige `isLoggedIn === true`; si no, sustituye la ruta por `/login` y recuerda el destino. | `src/components/IsPrivate.jsx` |
| `CuentaNecesaria` | Diálogo de la ficha del mapa que pide cuenta al intentar aparcar o responder «¿Había sitio?». | `src/components/CuentaNecesaria.jsx` |
| `Login` y `Signup` | Guardan el token tras entrar, piden validar la sesión y recuperan el [destino y la acción pendiente](flows.md). | `src/utils/volverA.js` |
| `Profile` | Saludo según la hora («Buenos días» antes de las 12, «Buenas tardes» antes de las 20, `getGreeting`), fecha en `es-ES`, rol (Administrador / Usuario según `isAdminIn`), contadores de favoritos y coches, pestañas con `ListaFavoritos` y `CarList`. Refresca la hora cada 60 000 ms. | `src/pages/Profile.jsx` |
| `config.service` | Añade `authorization: Bearer <authToken>` a cada petición si hay token. | `src/services/config.service.js` |

El flag `isAdminIn` solo cambia la UI (botones de administración en [calles](../calles/README.md)); la autorización real la hace el servidor.

## Depende de / lo usan

- Usa: API `/api/auth`, `localStorage`.
- Lo usan: todas las pantallas privadas (vía `IsPrivate`) y las que leen `AuthContext` (`CallesList`, `CallesDetails`, `MapViewDetails`, `ListaFavoritos`, `Profile`, `AppShell`).

## Ver también

[Flujos](flows.md) · [Estados](states.md) · [Componentes del cliente](../../architecture/components.md) · [Errores en la UI](../../operations/errors.md) · Decisión de guardar el JWT en `localStorage`: [ADR del servidor](../../../../server/docs/adr/)

## Hallazgos

- `authenticaUser` escribe la respuesta de `/auth/verify` con `console.log` en cada validación (`src/context/auth.context.js:24`).
- Los datos de la pestaña «favoritos» del perfil se piden dos veces: `Profile.fetchStats` y `ListaFavoritos.getData` llaman ambos a `GET /calle/favoritos`; lo mismo con `GET /car` (`Profile.fetchStats` y `CarList.getData`).
