---
title: Cliente — componentes (C4 nivel 3)
owner: curroga
sources:
  - src/index.js
  - src/App.js
  - src/context/auth.context.js
  - src/context/theme.context.jsx
  - src/components/**
  - src/pages/**
  - src/services/**
  - src/utils/volverA.js
status: current
---

# Componentes de la SPA (C4 nivel 3)

El cliente es un único contenedor: una SPA React 18 que se compila con Vite (`package.json:scripts.build`) y habla con la API REST de `server/` por HTTP con Axios (`src/services/config.service.js:service`). El contexto del sistema (niveles 1 y 2) está documentado en la documentación del servidor (`server/docs`): [contexto](../../../server/docs/architecture/c4-context.md) y [contenedores](../../../server/docs/architecture/c4-containers.md).

## Rutas → páginas → servicios → API

```mermaid
flowchart TB
    subgraph spa["SPA React (navegador)"]
        theme["ThemeWrapper + useTheme"]
        wrapper["AuthWrapper + AuthContext"]
        app["App: Routes"]
        shell["AppShell + ControlTema"]
        private["IsPrivate"]
        home["Mapa  / (portada provisional)"]
        login["Login  /login"]
        signup["Signup  /signup"]
        profile["Profile  /profile"]
        appearance["ProfileApariencia  /profile/apariencia"]
        clist["CallesList  /calles"]
        cdet["CallesDetails  /calles/:calleId/details"]
        cedit["CallesEdit  /calles/:calleId/edit"]
        cars["CarList  /cars"]
        errs["Error /error y NotFound *"]
        authsvc["auth.service"]
        callesvc["calles.service"]
        carsvc["cars.service"]
        axios["config.service: instancia Axios"]
    end
    storage[("localStorage: authToken")]
    temaStorage[("localStorage: gorrilla-tema")]
    api["API el-gorrilla-server (externo)"]
    osm["Teselas OpenStreetMap (externo)"]

    theme --> wrapper
    theme -->|"preferencia de tema"| temaStorage
    wrapper --> app
    app --> shell
    shell --> home
    shell --> login
    shell --> signup
    shell --> errs
    shell --> private
    private --> profile
    private --> appearance
    theme --> appearance
    private --> clist
    private --> cdet
    private --> cedit
    private --> cars
    wrapper --> authsvc
    login --> authsvc
    signup --> authsvc
    profile --> callesvc
    profile --> carsvc
    clist --> callesvc
    cdet --> callesvc
    cdet --> carsvc
    cedit --> callesvc
    cars --> carsvc
    authsvc --> axios
    callesvc --> axios
    carsvc --> axios
    axios -->|"lee el token"| storage
    axios -->|"HTTPS JSON, Bearer"| api
    clist -->|"Leaflet"| osm
```

| Componente | Responsabilidad | Código |
|---|---|---|
| Arranque | Carga `styles/tokens.css` y `index.css` (base global) y monta `ThemeWrapper` → `BrowserRouter` → `AuthWrapper` → `App`. Antes, un script en línea de `index.html` ya ha puesto `data-theme`. | `src/index.js`, `index.html` |
| `ThemeWrapper` / `useTheme` | Preferencia de tema `auto`/`light`/`dark` guardada en `localStorage` (`gorrilla-tema`); expone `{preferencia, temaEfectivo, setPreferencia}`, mantiene `data-theme` y `meta theme-color` y sigue al sistema en automático. Ver [estilos y temas](estilos-y-temas.md). | `src/context/theme.context.jsx`, `src/utils/tema.js` |
| `AuthWrapper` / `AuthContext` | Valida el token al arrancar con `GET /auth/verify` y expone `isLoggedIn`, `isAdminIn`, `user` y `authenticaUser`. Mientras valida, sustituye toda la app por un spinner. | `src/context/auth.context.js:AuthWrapper` |
| `App` | Tabla de rutas (`react-router-dom` 6). `/`, `/login`, `/signup`, `/error` y `*` son públicas; `/profile`, `/profile/apariencia`, `/calles`, `/calles/:calleId/details`, `/calles/:calleId/edit` y `/cars` van envueltas en `IsPrivate`. | `src/App.js:App` |
| `IsPrivate` | Si `isLoggedIn` no es `true`, sustituye la ruta por `/login` y guarda el destino en `location.state.volverA`. Ver [flujos de sesión](../features/sesion/flows.md). | `src/components/IsPrivate.jsx:IsPrivate` |
| `AppShell` | Rodea las rutas con cabecera, menú de cuenta y tema, enlace «Saltar al contenido» y pestañas Mapa · Mis coches · Perfil. | `src/components/shell/AppShell.jsx`, `src/components/shell/ControlTema.jsx` |
| `ProfileApariencia` | Selector de tema con tarjetas de vista previa. Usa el mismo `ThemeWrapper` que el menú de la cabecera. | `src/pages/ProfileApariencia.jsx`, `src/components/profile/VistaTema.jsx` |
| `TuCuenta` | Cambiar la contraseña y borrar la cuenta, dentro de `/profile`. Ver [perfil](../features/perfil/README.md#tu-cuenta). | `src/components/profile/TuCuenta.jsx` |
| Páginas | Una por ruta; ver cada funcionalidad abajo. | `src/pages/**`, `src/components/cars/CarList.jsx` (la ruta `/cars` monta un componente, no una página) |
| Servicios | Una función por endpoint; todas usan la misma instancia Axios. | `src/services/auth.service.js`, `src/services/calles.service.js`, `src/services/cars.service.js` |
| `config.service` | Instancia Axios con `baseURL` = `VITE_SERVER_URL` o `http://localhost:5005/api`; un interceptor de petición añade `authorization: Bearer <authToken>` si hay token en `localStorage`. | `src/services/config.service.js:service` |
| Mapas | `react-leaflet` sobre teselas `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`. | `src/components/maps/*.jsx` |

El diagrama resume el uso de mapas con la flecha de `CallesList`; `CallesDetails`, `CallesEdit` y `AddCalles` también cargan teselas (ver [calles](../features/calles/README.md)).

> Inferred: no hay gestor de estado global aparte de `AuthContext` y `ThemeContext` (solo el tema); cada página guarda sus datos en `useState` y los vuelve a pedir a la API al montarse (`useEffect(..., [])` en `CallesList`, `CallesDetails`, `CarList`, `ListaFavoritos`).

## Funcionalidades

| Funcionalidad | Pantallas |
|---|---|
| [sesion](../features/sesion/README.md) | AppShell, Login, Signup, IsPrivate, CuentaNecesaria (pendiente de integrar), Profile |
| [calles](../features/calles/README.md) | CallesList (lista y mapa), CallesDetails (favoritos, aparcar), CallesEdit, AddCalles |
| [coches](../features/coches/README.md) | CarList, AddCars, InfoCard |
| [perfil](../features/perfil/README.md) | Profile, TuCuenta, ProfileApariencia |

## Dependencias externas

- API REST: contrato en [Readme del servidor, Endpoints de la API](../../../server/Readme.md#endpoints-de-la-api).
- Autenticación (JWT, roles): [security/auth.md del servidor](../../../server/docs/security/auth.md).
- Teselas de OpenStreetMap, cargadas directamente desde el navegador (`src/components/maps/MapView.jsx:MapView`).

## Hallazgos

- `CLAUDE.md` describe `REACT_APP_SERVER_URL`, `npm start` «abre Create React App» y `npm run eject`; el código usa Vite y `import.meta.env.VITE_SERVER_URL` (`src/services/config.service.js`) y `package.json` no tiene script `eject`. `CLAUDE.md` está desactualizado.
- `src/test/utils.jsx:defaultAuthContext` simula campos que `AuthContext` no expone (`isLoading`, `storeToken`, `authenticateUser`, `logOutUser`); el contexto real expone `authenticaUser` (`src/context/auth.context.js:passedContext`).
