---
title: Despliegue
owner: curroga
sources:
  - ../.github/workflows/server.yml
  - Dockerfile
  - .dockerignore
  - docker-compose.yml
  - package.json
  - server.js
  - db/uri.js
  - config/index.js
  - config/proxy.js
  - routes/index.routes.js
  - services/cambiosPublicos.js
verified: pendiente (rama feat/predespliegue-api)
status: current
---

# Despliegue

**La API no está desplegada todavía:** solo se ejecuta en local. Ya hay una imagen Docker genérica (`Dockerfile`) y el plan de despliegue de esta página, pero el hosting está sin decidir entre Fly.io, Render Starter y Render Free, así que no hay configuración de hosting ni workflow de despliegue (el único workflow del servidor es `.github/workflows/server.yml`, en la raíz del repositorio, y solo ejecuta los tests). El cliente sí tiene configuración de Netlify en `client/`.

## Hoy: local y CI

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
| Producción, API | — (no desplegada) | Contenedor de `Dockerfile` en un hosting por decidir (owner: curroga) | TBD (owner: curroga) | Demo de Utrera en MongoDB Atlas (plan, ver abajo) |

## Plan de producción

```mermaid
flowchart LR
    user["Navegador"]
    netlify["Netlify<br/>SPA estática<br/>VITE_SERVER_URL=https://&lt;api&gt;/api"]
    subgraph host["Hosting por decidir (Fly.io, Render…)"]
        proxy["Proxy HTTPS del hosting"]
        api["Contenedor de la API<br/>Dockerfile, una instancia<br/>PORT o 5005"]
        proxy --> api
    end
    atlas[("MongoDB Atlas<br/>réplica gestionada")]
    user -->|"HTTPS"| netlify
    user -->|"HTTPS, API y SSE"| proxy
    api -->|"MONGODB_URI"| atlas
```

El navegador descarga la SPA de Netlify y llama directamente a la API (CORS con `ORIGIN`). La API corre en un contenedor detrás del proxy HTTPS del hosting y usa una réplica de MongoDB Atlas.

### Imagen Docker

`Dockerfile` no depende de ningún hosting (Fly.io, Render, Koyeb… construyen y ejecutan la misma imagen):

- Base `node:26.15.1-trixie-slim` (la misma versión de Node que `.nvmrc` y `package.json`), con `NODE_ENV=production`.
- Copia primero `package.json` y `package-lock.json` y ejecuta `npm ci --omit=dev`: la capa de dependencias se reutiliza mientras no cambien. Después copia el código.
- `.dockerignore` deja fuera `node_modules`, `env/` y cualquier archivo de entorno, `tests/`, `docs/`, cobertura, logs y `.git`. La imagen no lleva secretos: las variables llegan del hosting.
- Se ejecuta como el usuario sin privilegios `node` (uid 1000) con `CMD ["node", "server.js"]`. Al lanzar `node` directamente (no `npm start`), el proceso recibe SIGTERM y cierra en orden: conexiones SSE, servidor HTTP y MongoDB, con salida 0 (forzada a los 5 s, `server.js`).
- `EXPOSE 5005`: la API escucha en `PORT` o, si no está definida, en `5005`.

Probarla en local: `docker build -t el-gorrilla-api server/` y `docker run` con las variables de la tabla siguiente ([deploy-and-rollback.md](../operations/deploy-and-rollback.md)).

### Variables en producción

Detalle de cada variable en [config.md](../operations/config.md).

| Variable | Valor en producción |
|---|---|
| `TOKEN_SECRET` | Secreto largo y aleatorio, guardado como secreto del hosting. Sin él la API no arranca. |
| `MONGODB_URI` | URI `mongodb+srv://…` de Atlas con un usuario propio de la API y la base de la demo (por ejemplo `utrera-demo`). Secreta. |
| `ORIGIN` | Origen u orígenes del sitio de Netlify separados por comas, sin ruta (por ejemplo `https://<sitio>.netlify.app`; añade el dominio propio o las vistas previas si se usan). |
| `TRUST_PROXY` | `1`: detrás del proxy del hosting, para que los límites por IP usen la IP real del usuario. |
| `PORT` | Solo si el hosting fija el puerto (Render define `PORT`); si no, `5005` y el hosting debe enviar el tráfico a ese puerto. |

### Cabeceras de seguridad

La API envía las suyas en todas las respuestas ([config.md](../operations/config.md#cabeceras-de-seguridad)); el proxy del hosting debe conservarlas y no guardar en caché `/api/auth` (`Cache-Control: no-store`). El HTTPS y, si se quiere, HSTS del dominio de la API son del proxy. Las cabeceras de la web están en [`netlify.toml`](../../../client/netlify.toml).

### Chequeo de salud

El hosting debe comprobar `GET /api/salud`: `200` `{"estado":"ok","mongo":"conectado"}` si MongoDB está conectado y `503` `{"estado":"error","mongo":"desconectado"}` si no (`routes/index.routes.js`). El proceso solo empieza a escuchar con la base lista y sale con código 1 si no puede conectarse, así que un contenedor que no conecta con Atlas se reinicia en vez de quedarse sirviendo errores.

### Tiempo real (SSE): una sola instancia siempre encendida

`GET /api/calle/publico/cambios` mantiene abiertas conexiones Server-Sent Events ([ADR 0005](../adr/0005-change-stream-y-sse-para-el-mapa.md)). Eso condiciona el hosting:

- **Una sola instancia.** Los límites de inicio de sesión, de registros y de movimientos al aparcar y los límites de conexiones del mapa (5 por IP, 500 en total) están en memoria del proceso; con varias instancias cada una tendría los suyos.
- **Siempre encendida.** Un plan gratuito que duerme la instancia por inactividad corta las conexiones SSE y hace esperar al primer visitante mientras arranca (y vuelve a conectar con Atlas).
- **Tiempo de inactividad del proxy mayor de 25 s.** La API envía `: latido` cada 25 s; si el proxy corta antes las conexiones sin tráfico, el mapa se reconecta una y otra vez.
- **Sin buffering.** La API envía `Cache-Control: no-cache, no-transform` y `X-Accel-Buffering: no`; el proxy debe entregar cada evento al momento, sin acumular la respuesta.

### MongoDB Atlas (plan Free)

- Es una réplica (*replica set*), así que admite las transacciones ([ADR 0001](../adr/0001-replica-set-y-transacciones.md)) y los change streams que usa el mapa en directo.
- Límites del plan Free relevantes aquí: 0,5 GB de almacenamiento, 100 operaciones por segundo y 500 conexiones. Para la demo de Utrera sobran; un uso real tendría que revisarlos.
- Lista de IP permitidas: los hostings con IP de salida no fija obligan a permitir `0.0.0.0/0` (cualquier IP, protegido solo por usuario y contraseña) o a contratar una IP de salida estática si el hosting la ofrece. Es parte de la decisión de hosting.
- Datos publicados: la demo de Utrera sin login de vecinos (`simulate:demo -- --zona utrera --sin-acceso`), cargada una vez desde una máquina de confianza ([deploy-and-rollback.md](../operations/deploy-and-rollback.md)).

## Integración continua

| Repositorio | Workflow | Disparadores | Pasos | Límite |
|---|---|---|---|---|
| Servidor | `.github/workflows/server.yml` (job `test`) | `pull_request` y `push` a `master` que cambien `server/`, `.nvmrc` o el propio workflow | `actions/checkout@v5` sin credenciales persistidas → Node 26.15.1 → `npm ci --no-audit --no-fund` → `npm run test:run` | `timeout-minutes: 15` |
| Cliente | [`.github/workflows/client.yml`](../../../.github/workflows/client.yml) (job `test-and-build`) | `pull_request` y `push` a `master` que cambien `client/`, `.nvmrc` o el propio workflow | checkout → Node 26.15.1 → `npm ci --no-audit --no-fund` → `npm run test:run` → `npm run build` | `timeout-minutes: 15` |

Ambos tienen `permissions: contents: read` y cancelan la ejecución anterior del mismo PR (`concurrency`). La CI no construye la imagen Docker.

Pasos de despliegue y vuelta atrás: [deploy-and-rollback.md](../operations/deploy-and-rollback.md).

## Open questions

- ¿Qué hosting se usa para la API: Fly.io, Render Starter o Render Free? Render Free duerme la instancia por inactividad, lo que choca con el SSE (ver arriba). (owner: curroga)
- ¿Cuál es la URL del sitio del cliente en Netlify y qué valor tendrá allí `VITE_SERVER_URL`? Sin esa variable el cliente publicado llama a `http://localhost:5005/api` ([`src/services/config.service.js`](../../../client/src/services/config.service.js)). (owner: curroga)
- ¿Lista de IP de Atlas abierta (`0.0.0.0/0`) o IP de salida estática del hosting? (owner: curroga)
- ~~¿Qué base de datos usará producción?~~ Resuelto: MongoDB Atlas con la demo de Utrera sin login de vecinos.
