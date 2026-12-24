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
        home["Mapa  / (portada)"]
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
    home --> callesvc
    home --> carsvc
    home -->|"Leaflet"| osm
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
| Arranque | Carga `styles/tokens.css` y `index.css` (base global) y monta `ThemeWrapper` → `BrowserRouter` → `AuthWrapper` → `App`. El router va sin transiciones de React (`useTransitions={false}`): cada navegación se pinta en la misma pulsación, de lo que dependen «Buscar calle» y la salida desde una página privada. Antes, un script en línea de `index.html` ya ha puesto `data-theme`. | `src/index.js`, `src/utils/router.js`, `index.html` |
| `ThemeWrapper` / `useTheme` | Preferencia de tema `auto`/`light`/`dark` guardada en `localStorage` (`gorrilla-tema`); expone `{preferencia, temaEfectivo, setPreferencia}`, mantiene `data-theme` y `meta theme-color` y sigue al sistema en automático. Ver [estilos y temas](estilos-y-temas.md). | `src/context/theme.context.jsx`, `src/utils/tema.js` |
| `AuthWrapper` / `AuthContext` | Valida el token al arrancar con `GET /auth/verify` y expone `isLoggedIn`, `isAdminIn`, `user` y `authenticaUser`. Mientras valida, sustituye toda la app por la marca y «Comprobando tu sesión…». | `src/context/auth.context.js:AuthWrapper` |
| `App` | Tabla de rutas (`react-router` 7). `/`, `/login`, `/signup`, `/error` y `*` son públicas; `/profile`, `/profile/apariencia`, `/calles`, `/calles/:calleId/details`, `/calles/:calleId/edit` y `/cars` van envueltas en `IsPrivate`. | `src/App.js:App` |
| `IsPrivate` | Si `isLoggedIn` no es `true`, sustituye la ruta por `/login` y guarda el destino en `location.state.volverA`. Ver [flujos de sesión](../features/sesion/flows.md). | `src/components/IsPrivate.jsx:IsPrivate` |
| `AppShell` | Rodea las rutas con cabecera, menú de cuenta y tema, enlace «Saltar al contenido» y las secciones Mapa · Mis coches · Perfil: pestañas abajo en el móvil, en la barra superior desde 48rem. En el mapa del móvil la barra flota y deja un hueco para el buscador (`barra.context.js`). | `src/components/shell/AppShell.jsx`, `src/components/shell/ControlTema.jsx` |
| `ProfileApariencia` | Selector de tema con tarjetas de vista previa. Usa el mismo `ThemeWrapper` que el menú de la cabecera. | `src/pages/ProfileApariencia.jsx`, `src/components/profile/VistaTema.jsx` |
| `TuCuenta` | Cambiar la contraseña y borrar la cuenta, dentro de `/profile`. Ver [perfil](../features/perfil/README.md#tu-cuenta). | `src/components/profile/TuCuenta.jsx` |
| Páginas | Una por ruta; ver cada funcionalidad abajo. | `src/pages/**`, `src/components/cars/CarList.jsx` (la ruta `/cars` monta un componente, no una página) |
| Servicios | Una función por endpoint; todas usan la misma instancia Axios. | `src/services/auth.service.js`, `src/services/calles.service.js`, `src/services/cars.service.js` |
| `config.service` | Instancia Axios con `baseURL` = `VITE_SERVER_URL` o `http://localhost:5005/api`; un interceptor de petición añade `authorization: Bearer <authToken>` si hay token en `localStorage`. | `src/services/config.service.js:service` |
| `Mapa` (portada) | Junta la lectura pública, la ubicación, la calle elegida (`?calle=<id>`) y el marco: hoja en el móvil, panel en el escritorio. Ver [abajo](#portada). | `src/pages/Mapa.jsx`, `src/components/mapa-publico/**` |
| Mapas de gestión | `react-leaflet` sobre teselas `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`. Los usan la lista, el detalle y los formularios de calles. | `src/components/maps/*.jsx` |

### Portada

| Pieza | Responsabilidad | Código (`src/components/mapa-publico/`) |
|---|---|---|
| `useLectura` | Lista pública, su edad en minutos y si se ha perdido la conexión. | `useLectura.js` |
| `callesParaElMapa` | Convierte la respuesta en calles ordenadas, con su estado, frase, distancia y caducidad. | `src/utils/disponibilidad.js` |
| `MapaCalles` | El mapa de Leaflet. Recibe las calles ya ordenadas y el `margen` que tapan las demás piezas. | `MapaCalles.jsx` |
| `CapaCalles` | Pinta los trazados, coloca símbolos y nombres y decide qué calle se ha tocado. | `mapa/CapaCalles.jsx`; cálculo puro en `mapa/geometria.js` y `mapa/colocar.js` |
| `Camara` / `Rueda` / `Controles` | Mueven el mapa: encuadre y calle elegida / rueda del ratón, solo con el panel / botones de zoom y ubicación. | `mapa/*.jsx` |
| `HojaCalles` / `PanelCalles` | El marco de la lista y la ficha: hoja arrastrable o panel de 380 px. | `HojaCalles.jsx`, `paradas.js`, `PanelCalles.jsx` |
| `ListaCalles` / `FichaCalle` | El contenido, el mismo en los dos marcos. | `ListaCalles.jsx`, `FichaCalle.jsx`, `Azulejo.jsx`, `SelectorCoche.jsx`, `PreguntaVecinal.jsx` |
| `Flota` | Avisos sobre el mapa: sin conexión, ubicación, «¿Te vas de…?» y bienvenida. | `Flota.jsx`, `AvisosAparcados.jsx` |
| `useUbicacion` | Una lectura de la ubicación por pulsación, solo en memoria. | `src/hooks/useUbicacion.js` |

`useEscritorio` (`min-width: 48rem`) decide el marco; el mismo corte está en `mapa-publico.css`, `portada.css` y `shell.css`. Al cruzarlo el mapa no se vuelve a montar.

El diagrama resume el uso de mapas con las flechas de `Mapa` y `CallesList`; `CallesDetails`, `CallesEdit` y `AddCalles` también cargan teselas (ver [calles](../features/calles/README.md)).

> Inferred: no hay gestor de estado global aparte de `AuthContext` y `ThemeContext` (solo el tema); cada página guarda sus datos en `useState` y los vuelve a pedir a la API al montarse (`useEffect(..., [])` en `CallesList`, `CallesDetails`, `CarList`, `ListaFavoritos`).

## Funcionalidades

| Funcionalidad | Pantallas |
|---|---|
| [mapa](../features/mapa/flujo.md) | Mapa (portada), CuentaNecesaria |
| [sesion](../features/sesion/README.md) | AppShell, Login, Signup, IsPrivate, Profile |
| [calles](../features/calles/README.md) | CallesList (lista y mapa), CallesDetails (favoritos, aparcar), CallesEdit y AddCalles (marcador y trazado) |
| [coches](../features/coches/README.md) | CarList, AddCars, InfoCard |
| [perfil](../features/perfil/README.md) | Profile, TuCuenta, ProfileApariencia |

## Dependencias externas

- API REST: contrato en [Readme del servidor, Endpoints de la API](../../../server/Readme.md#endpoints-de-la-api).
- Autenticación (JWT, roles): [security/auth.md del servidor](../../../server/docs/security/auth.md).
- Teselas de OpenStreetMap, cargadas directamente desde el navegador (`src/components/mapa-publico/MapaCalles.jsx`, `src/components/maps/MapaCalle.jsx`).
- «Cómo llegar» es un enlace a Google Maps con la calle como destino; no se carga nada de Google hasta pulsarlo.

## Hallazgos

- `CLAUDE.md` describe `REACT_APP_SERVER_URL`, `npm start` «abre Create React App» y `npm run eject`; el código usa Vite y `import.meta.env.VITE_SERVER_URL` (`src/services/config.service.js`) y `package.json` no tiene script `eject`. `CLAUDE.md` está desactualizado.
- `src/test/utils.jsx:defaultAuthContext` simula campos que `AuthContext` no expone (`isLoading`, `storeToken`, `authenticateUser`, `logOutUser`); el contexto real expone `authenticaUser` (`src/context/auth.context.js:passedContext`).
