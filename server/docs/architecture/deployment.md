---
title: Despliegue
owner: curroga
sources:
  - ../.github/workflows/server.yml
  - docker-compose.yml
  - package.json
  - server.js
  - db/uri.js
  - config/index.js
verified: 5b04d6c
status: current
---

# Despliegue

**La API no está desplegada todavía:** solo se ejecuta en local. No hay Dockerfile de la API, ni configuración de hosting, ni workflow de despliegue (el único workflow del servidor es `.github/workflows/server.yml`, en la raíz del repositorio, y solo ejecuta los tests). El cliente sí tiene configuración de Netlify en `client/`.

```mermaid
flowchart TB
    dev["Desarrollador"]
    subgraph local["Local - máquina del desarrollador"]
        api["API<br/>npm run dev / npm start<br/>puerto PORT o 5005"]
        mongo[("MongoDB rs0<br/>Docker, 127.0.0.1:27017")]
        spa["SPA<br/>vite, puerto 3000"]
        spa --> api --> mongo
    end
    subgraph gh["GitHub Actions"]
        ciS["CI servidor<br/>npm run test:run"]
        ciC["CI cliente<br/>test:run + build"]
    end
    netlify["Netlify<br/>sitio estático del cliente"]
    dev -->|"push / PR"| ciS
    dev -->|"push / PR"| ciC
    dev --> local
    gh -.->|"no despliega"| netlify
```

> Inferred: Netlify construye el cliente por su propia integración con el repositorio (`netlify.toml` define `npm run build` y publica `build`); el workflow de CI del cliente no despliega.

| Entorno | URL | Dónde se ejecuta | Desplegado por | Datos |
|---|---|---|---|---|
| Local | API: `http://localhost:5005` (o `PORT`); SPA: `http://localhost:3000` | Máquina del desarrollador: API con Node (`package.json`, scripts `dev`/`start`), MongoDB en Docker (`docker-compose.yml`), SPA con Vite ([`vite.config.js`](../../../client/vite.config.js), `server.port: 3000`) | A mano ([local-setup.md](../operations/local-setup.md)) | Los del volumen Docker `mongo-data` |
| CI | — | GitHub Actions, `ubuntu-latest`, Node 26.15.1 (desde `.nvmrc`) | `push` a `master` y `pull_request` | Servidor: MongoDB en memoria temporal (`tests/setup.mjs`, `MongoMemoryReplSet`) |
| Producción, cliente | TBD (owner: curroga) | Netlify: `npm run build`, publica `build`, `NODE_VERSION = "26.15.1"`, redirección SPA `/*` → `/index.html` ([`netlify.toml`](../../../client/netlify.toml)) | Netlify | — |
| Producción, API | — (no desplegada) | TBD (owner: curroga) | TBD (owner: curroga) | TBD (owner: curroga) |

## Integración continua

| Repositorio | Workflow | Disparadores | Pasos | Límite |
|---|---|---|---|---|
| Servidor | `.github/workflows/server.yml` (job `test`) | `pull_request` y `push` a `master` que cambien `server/`, `.nvmrc` o el propio workflow | `actions/checkout@v5` sin credenciales persistidas → Node 26.15.1 → `npm ci --no-audit --no-fund` → `npm run test:run` | `timeout-minutes: 15` |
| Cliente | [`.github/workflows/client.yml`](../../../.github/workflows/client.yml) (job `test-and-build`) | `pull_request` y `push` a `master` que cambien `client/`, `.nvmrc` o el propio workflow | checkout → Node 26.15.1 → `npm ci --no-audit --no-fund` → `npm run test:run` → `npm run build` | `timeout-minutes: 15` |

Ambos tienen `permissions: contents: read` y cancelan la ejecución anterior del mismo PR (`concurrency`).

## Preparado para un despliegue futuro

Lo que el código ya prevé aunque no haya despliegue:

- `TRUST_PROXY` (por defecto `0`) fija los proxies de confianza; detrás del proxy de un hosting se pone `1` para que los límites por IP usen la IP real ([config.md](../operations/config.md)).
- `MONGODB_URI` puede apuntar a una réplica gestionada; `Readme.md` cita MongoDB Atlas.
- CORS solo acepta el origen de `ORIGIN` ([config.md](../operations/config.md)).

Pasos de despliegue y vuelta atrás: [deploy-and-rollback.md](../operations/deploy-and-rollback.md).

## Open questions

- ¿Dónde y cómo se desplegará la API (hosting, proxy, HTTPS)? (owner: curroga)
- ¿Cuál es la URL del sitio del cliente en Netlify y qué valor tiene allí `VITE_SERVER_URL`? Sin esa variable el cliente llama a `http://localhost:5000/api` ([`src/services/config.service.js`](../../../client/src/services/config.service.js)). (owner: curroga)
- ¿Qué base de datos usará producción? (owner: curroga)
