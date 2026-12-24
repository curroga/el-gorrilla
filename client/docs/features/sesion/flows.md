---
title: Sesión (UI) — flujos
owner: curroga
sources:
  - src/context/auth.context.js
  - src/components/IsPrivate.jsx
  - src/components/Login.jsx
  - src/components/shell/AppShell.jsx
  - src/components/CuentaNecesaria.jsx
  - src/utils/volverA.js
  - src/pages/Signup.jsx
  - src/services/auth.service.js
  - src/services/config.service.js
  - src/hooks/useCargaLista.js
  - src/components/profile/TuCuenta.jsx
status: current
---

# Flujos de sesión

Los flujos del lado del servidor (emisión y verificación del JWT) están en los [flujos de auth del servidor](../../../../server/docs/features/auth/README.md).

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
    W->>W: isFetching = true, pinta la marca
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
        P-->>U: Sustituye la ruta por /login con volverA
    end
```

Código: `src/context/auth.context.js:authenticaUser`, `src/components/IsPrivate.jsx`, `src/services/config.service.js` (interceptor). No hay reintentos ni timeout configurado en la instancia Axios.

## Cómo se conserva el destino

- **Ruta privada:** `IsPrivate` guarda en `location.state.volverA` la ruta solicitada, incluidos consulta y fragmento. Por ejemplo, al pulsar «Mis coches» sin sesión se pasa por `/login` y se vuelve a `/cars`. No se abre un diálogo.
- **Cabecera y menú:** «Entrar» y «Crear cuenta» toman como destino la ruta actual desde fuera de los formularios. Desde `/login` o `/signup`, conservan el destino de vuelta y la acción pendiente, igual que los enlaces al pie de los formularios.
- **Acción en una calle:** `CuentaNecesaria` muestra «Para avisar de que aparcas necesitas una cuenta» o, desde «¿Había sitio?», «Para responder necesitas una cuenta». «Crear cuenta» abre `/signup` y «Ya tengo cuenta» abre `/login`. La hoja envía `volverA` (por defecto, la ruta actual) y, si se proporciona, `accionPendiente`. «Ahora no», Escape o tocar el fondo cierran la hoja sin navegar. Tab y Mayús+Tab mantienen el foco dentro; al cerrar vuelve al elemento anterior si sigue presente.

`src/utils/volverA.js` usa `/` si el destino no es texto, no empieza por una sola barra, contiene una barra inversa o resuelve a `/login` o `/signup`. La comprobación incluye variantes equivalentes como `/LOGIN` y `/signup/`, aunque lleven consulta o fragmento. Tras entrar, `destinoTrasEntrar` devuelve la ruta y solo la acción como estado, o `null` si no la hay.

Ejemplo de las pruebas: `{ volverA: '/calles/abc/details', accionPendiente: 'aparcar' }` lleva a `/calles/abc/details` con `{ accionPendiente: 'aparcar' }`. **El retorno no aparca el coche:** la ficha del mapa se abre en la misma calle, con el selector de coche o la respuesta elegida, y espera a que se confirme.

## Entrar y crear cuenta

1. En `/signup`, `Signup` envía `{ username, email, password }` a `POST /auth/signup`. Si se crea la cuenta, intenta entrar automáticamente. En `/login` se empieza directamente por el paso siguiente.
2. Ambos formularios envían `{ username, password }` a `POST /auth/login`. Al recibir el token, lo guardan en `localStorage` como `authToken`, llaman a `authenticaUser()` sin esperar su resultado y sustituyen el formulario en el historial por el destino de vuelta.
3. Durante la verificación se muestra el indicador de carga. Si falla, el contexto queda sin sesión y las rutas privadas vuelven a exigirla.

| Fallo | Resultado |
|---|---|
| Registro: 400 o 409 | Alerta con `errorMessage` o «No hemos podido crear la cuenta.» |
| Entrada manual: 400 o 401 | Alerta con `errorMessage` o «No hemos podido entrar. Revisa el usuario y la contraseña.» |
| Entrada manual: 429 (límite temporal por IP) | El formulario permanece abierto y muestra «Demasiados intentos de inicio de sesión. Inténtalo de nuevo más tarde.» |
| Otro error de registro o entrada manual | Navegación a `/error`. |
| Falla la entrada automática tras el alta | Se sustituye el registro por `/login` conservando el estado de vuelta. No se repite el alta. |

Código: `src/components/Login.jsx:handleLogin` y `src/pages/Signup.jsx:handleSignup`.

## Salir

«Salir» en el menú usa `cerrarSesion` (`src/context/auth.context.js`) para borrar `authToken` y llamar a `authenticaUser()` sin token. `AppShell` cierra el menú y navega a `/`. No se llama a un endpoint de revocación: el token sigue siendo válido en el servidor hasta que caduque.

## Cambiar la contraseña y borrar la cuenta

Los dos formularios están en [Perfil › Tu cuenta](../perfil/README.md#tu-cuenta).

- **Contraseña cambiada:** se guarda el `authToken` nuevo sin volver a validar la sesión, porque la cuenta es la misma y validar desmontaría la página. El token anterior deja de valer.
- **Cuenta borrada:** se borran los datos locales del usuario, se usa `cerrarSesion` y se sustituye la ruta por `/`.
- **Respuesta tardía:** si `authToken` ya no es el que se envió (otra pestaña ha salido o ha entrado con otra cuenta), no se toca la sesión nueva.
- **401:** cierra la sesión y pide entrar. Una contraseña actual incorrecta llega como 403 y no cierra nada.

## Sesión caducada en las listas

Al cargar las listas privadas de calles, coches o calles favoritas, un 401 cierra la sesión del mismo modo si el token no ha cambiado desde que empezó la petición. `IsPrivate` abre `/login` y permite volver a la ruta anterior tras entrar. Si el token ha cambiado antes de la respuesta, el 401 no cierra la sesión nueva: aparece el error de carga con «Reintentar».
