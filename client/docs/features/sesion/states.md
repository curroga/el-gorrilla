---
title: Sesión (UI) — estados
owner: curroga
sources:
  - src/context/auth.context.js
  - src/components/Login.jsx
  - src/components/shell/AppShell.jsx
  - src/pages/Signup.jsx
  - src/components/IsPrivate.jsx
  - src/components/profile/TuCuenta.jsx
status: current
---

# Estados de la sesión en el cliente

## AuthContext

Estado derivado de `isFetching`, `isLoggedIn` e `isAdminIn` en `src/context/auth.context.js:AuthWrapper`.

```mermaid
stateDiagram-v2
    [*] --> Validando: montaje de AuthWrapper
    Validando --> Anonimo: verify falla
    Validando --> Usuario: verify 200, role no es admin
    Validando --> Admin: verify 200, role admin
    Anonimo --> Validando: login correcto
    Usuario --> Validando: login o logout
    Admin --> Validando: login o logout
```

| Estado | `isFetching` | `isLoggedIn` | `isAdminIn` | `user` | Qué se pinta |
|---|---|---|---|---|---|
| Validando | `true` | sin cambio | sin cambio | sin cambio | solo el spinner, la app está desmontada |
| Anonimo | `false` | `false` | `false` | `null` | rutas públicas; las privadas redirigen a `/login` con `volverA` |
| Usuario | `false` | `true` | `false` | payload de `/auth/verify` | rutas privadas sin botones de admin |
| Admin | `false` | `true` | `true` | payload de `/auth/verify` | rutas privadas con botones de admin |

| Desde | Hacia | Disparador | Guarda | Código |
|---|---|---|---|---|
| — | Validando | montaje | — | `AuthWrapper` `useEffect(..., [])` |
| Validando | Usuario / Admin | `verifyService` resuelve | `response.data.role === "admin"` decide Admin | `authenticaUser` (bloque `try`) |
| Validando | Anonimo | `verifyService` lanza | — | `authenticaUser` (bloque `catch`) |
| Anonimo / Usuario / Admin | Validando | login correcto | token guardado en `localStorage` | `Login.handleLogin` o entrada automática de `Signup` |
| Usuario / Admin | Validando | «Salir» | token borrado | `src/components/shell/AppShell.jsx:handleLogout` |
| Usuario / Admin | Anonimo | cuenta borrada | token borrado | `src/components/profile/TuCuenta.jsx:BorrarCuenta` |

El estado no se persiste: al recargar la página se vuelve a Validando y se pregunta al servidor. El token se guarda en `localStorage` como `authToken`. El [destino y la acción pendiente](flows.md) viajan en el estado de navegación de React Router, no en `AuthContext`.

## Hallazgos

- El bloque `try` de `authenticaUser` pone `isAdminIn` a `true` si el rol es `admin`, pero nunca lo pone a `false`. Si un admin inicia sesión como usuario normal desde `/login` sin cerrar sesión antes (la ruta sigue accesible con sesión), la validación termina con `isLoggedIn = true` pero `isAdminIn` sigue en `true`: la UI acaba en Admin en lugar de Usuario y muestra botones de administración. El servidor sigue rechazando las acciones (los endpoints de admin exigen rol en el servidor, ver [auth del servidor](../../../../server/docs/security/auth.md)).
- Validando desmonta toda la app (`return` temprano en `AuthWrapper`), así que login y logout pierden el estado local de la página activa (formularios, pestaña de perfil).
