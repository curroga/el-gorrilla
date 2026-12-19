---
title: El Gorrilla Client — documentación
owner: curroga
sources:
  - package.json
  - src/App.js
  - src/services/config.service.js
  - netlify.toml
verified: 580de48
status: current
---

# El Gorrilla Client — documentación

SPA en React 18 + Vite (React Router 6, Leaflet, Axios; CSS propio sobre tokens semánticos con tema claro y oscuro, sin Bootstrap) para buscar aparcamiento: ver calles en un mapa con sus plazas libres y ocupadas, registrar tus coches y aparcarlos (`package.json`, `src/App.js`). Habla con la API REST de [el-gorrilla-server](https://github.com/curroga/el-gorrilla-server) y se publica como sitio estático en Netlify (`netlify.toml`).

La documentación del sistema completo (contexto, contenedores, decisiones, seguridad y la API) vive en el repositorio del servidor; aquí solo está lo propio del cliente.

La **propuesta de producto** (visión, modelo de avisos y niveles de disponibilidad, roles y fases) está en [producto/propuesta.md](producto/propuesta.md), y los diseños que la acompañan en [`design/`](../design/) (`design/movil-primero/` es la dirección elegida).

## Empieza aquí

Puesta en marcha rápida (detalle en [local-setup](operations/local-setup.md)): con Node 24 y el servidor arrancado en local,

```bash
npm ci
VITE_SERVER_URL=http://localhost:5005/api npm run dev   # abre http://localhost:3000
npm run test:run
```

`VITE_SERVER_URL` hace falta porque el cliente apunta por defecto a `http://localhost:5000/api` y el servidor escucha por defecto en el 5005 (ver [configuración](operations/config.md)).

## Documentos del cliente

| Documento | Qué contiene |
|---|---|
| [architecture/components.md](architecture/components.md) | C4 nivel 3 de la SPA: rutas, páginas, `AuthContext`/`IsPrivate`, servicios y API. |
| [architecture/estilos-y-temas.md](architecture/estilos-y-temas.md) | Tokens semánticos (`src/styles/tokens.css`), tema claro/oscuro/automático, script sin destello y `useTheme`. |
| [architecture/deployment.md](architecture/deployment.md) | Build y redirecciones en Netlify, Node 24 y el workflow de CI. |
| [operations/local-setup.md](operations/local-setup.md) | Requisitos, pasos para arrancarlo en local, verificación y problemas frecuentes. |
| [operations/config.md](operations/config.md) | `VITE_SERVER_URL` y su valor por defecto, ajustes de Vite y el desajuste de puertos con el servidor. |
| [operations/errors.md](operations/errors.md) | Qué ve el usuario ante cada error de la API, pantalla por pantalla. |

## Funcionalidades (UI)

| Funcionalidad | Qué hace | Documentos |
|---|---|---|
| [sesion](features/sesion/README.md) | Registro, login, logout, rutas privadas y perfil. | [flujos](features/sesion/flows.md) · [estados](features/sesion/states.md) |
| [calles](features/calles/README.md) | Lista y mapa de calles, detalle, favoritos, aparcar y retirar, alta/edición/borrado de admin. | [flujos](features/calles/flows.md) · [estados](features/calles/states.md) |
| [coches](features/coches/README.md) | Alta, edición y borrado de los vehículos del usuario. | [flujos](features/coches/flows.md) (sin `states.md`: no hay ciclo de vida en la UI) |

Ninguna funcionalidad del cliente tiene `data.md`: el modelo de datos es del servidor.

## Documentación del servidor (sistema)

- [Índice de la documentación del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/README.md)
- [Contexto (C4 nivel 1)](https://github.com/curroga/el-gorrilla-server/blob/master/docs/architecture/c4-context.md) · [Contenedores (C4 nivel 2)](https://github.com/curroga/el-gorrilla-server/blob/master/docs/architecture/c4-containers.md)
- [Glosario](https://github.com/curroga/el-gorrilla-server/blob/master/docs/glossary.md)
- [Decisiones (ADR)](https://github.com/curroga/el-gorrilla-server/blob/master/docs/adr/)
- [Autenticación y roles](https://github.com/curroga/el-gorrilla-server/blob/master/docs/security/auth.md)
- Funcionalidades del servidor: [auth](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/auth/README.md) · [calles](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/calles/README.md) · [coches](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/coches/README.md) · [aparcamiento](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/aparcamiento/README.md)
- [Contrato de la API (endpoints)](https://github.com/curroga/el-gorrilla-server/blob/master/Readme.md#endpoints-de-la-api)

## Mantenerla al día

Cada documento lista el código que describe (`sources`) y el commit en el que se comprobó por última vez (`verified`). Ejecuta `/skill:architecture-docs check` para ver qué ha cambiado desde entonces y `/skill:architecture-docs update` para ponerla al día.
