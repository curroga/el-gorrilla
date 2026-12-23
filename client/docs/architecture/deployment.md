---
title: Cliente — despliegue y CI
owner: curroga
sources:
  - netlify.toml
  - vite.config.js
  - package.json
  - ../.github/workflows/client.yml
verified: 580de48
status: current
---

# Despliegue y CI

El cliente se publica como sitio estático en Netlify (`netlify.toml`). La CI de GitHub Actions ejecuta tests y build en cada PR y en cada push a `master` que cambie `client/`, `.nvmrc` o el propio workflow (`.github/workflows/client.yml`, en la raíz del repositorio). El despliegue del servidor está documentado en `server/`: [deployment del servidor](../../../server/docs/architecture/deployment.md).

```mermaid
flowchart LR
    dev["Desarrollador"] -->|"push o PR"| gh["GitHub: el-gorrilla"]
    gh -->|"pull_request, push a master"| ci["GitHub Actions: CI test-and-build"]
    gh -->|"disparador TBD"| netlify["Netlify: npm run build"]
    netlify -->|"publica build/"| cdn["Sitio estático Netlify"]
    user["Navegador"] -->|"HTTPS"| cdn
    user -->|"VITE_SERVER_URL"| api["API el-gorrilla-server"]
```

## Build en Netlify

| Ajuste | Valor | Fuente |
|---|---|---|
| Comando | `npm run build` (→ `vite build`) | `netlify.toml:[build].command`, `package.json:scripts.build` |
| Directorio publicado | `build` | `netlify.toml:[build].publish`, `vite.config.js:build.outDir` |
| Versión de Node | `26.15.1` | `netlify.toml:[build.environment].NODE_VERSION` |
| Redirecciones SPA | `/*` → `/index.html` con estado `200` | `netlify.toml:[[redirects]]` |
| `VITE_SERVER_URL` en producción | `https://<api>/api` cuando la API esté desplegada (URL TBD, owner: curroga) | variables de build de Netlify, no está en el repositorio |

La regla de redirección hace que cualquier ruta (`/calles/:calleId/details`, `/profile`…) sirva `index.html` y que `react-router-dom` resuelva la ruta en el navegador (`src/App.js:App`). La regla vive solo en `netlify.toml`; `public/_redirects` se eliminó para no mantenerla en dos sitios (#10).

`VITE_SERVER_URL` se sustituye en tiempo de build (`import.meta.env`, `src/services/config.service.js`):

- Tiene que incluir `/api` al final: `https://<api>/api`.
- Se define en las variables de build de Netlify, no en el navegador ni en el servidor.
- Cambiarla exige un build nuevo (volver a desplegar el sitio); el bundle ya publicado conserva el valor anterior.
- Hasta entonces, el bundle de producción llama a `http://localhost:5005/api`, que en el navegador de un visitante no existe.

El orden de despliegue (API, verificación con `GET /api/salud` y después la variable en Netlify) está en [despliegue y vuelta atrás del servidor](../../../server/docs/operations/deploy-and-rollback.md).

| Entorno | URL | Dónde corre | Desplegado por | API |
|---|---|---|---|---|
| local | `http://localhost:3000` (`vite.config.js:server.port`) | `npm run dev` | el desarrollador | ver [configuración](../operations/config.md) |
| producción | TBD (owner: curroga) | Netlify | TBD (owner: curroga) | TBD (owner: curroga) |

## CI (`.github/workflows/client.yml`)

| Paso | Detalle |
|---|---|
| Disparadores | `pull_request` (cualquier rama) y `push` a `master`, solo si cambian `client/**`, `.nvmrc` o el propio workflow |
| Permisos | `contents: read` |
| Concurrencia | grupo `client-ci-<ref>` en PRs (cancela la ejecución anterior) y `client-ci-<sha>` en pushes a `master` |
| Runner | `ubuntu-latest`, `timeout-minutes: 15`, comandos en `client/` (`defaults.run.working-directory`) |
| Checkout | `actions/checkout@v5` con `persist-credentials: false` |
| Node | `actions/setup-node@v5`, `node-version-file: .nvmrc` (npm 10 de Node 22 falla resolviendo peer dependencies, según el comentario del workflow) |
| Instalación | `npm ci --no-audit --no-fund` |
| Tests | `npm run test:run` (`vitest run`) |
| Build | `npm run build` |

La CI no despliega: solo valida. No hay paso de lint ni de cobertura.

## Hallazgos

- El servidor todavía no está desplegado (decisión S3 de `odd/tasks/architecture-docs.md`), así que un cliente publicado en Netlify no tiene API a la que llamar hasta que exista una URL de producción. Ya hay imagen Docker y plan de despliegue de la API; falta elegir el hosting ([deployment del servidor](../../../server/docs/architecture/deployment.md)).

## Open questions

- ¿Cuál es la URL de producción del sitio en Netlify y qué dispara el despliegue (integración Git de Netlify, deploy manual)? (owner: curroga)
- ¿Qué URL tendrá la API? `VITE_SERVER_URL` será esa URL con `/api`. (owner: curroga)
- ¿Hay deploy previews de PR en Netlify? (owner: curroga)
