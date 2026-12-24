---
title: Puesta en marcha en local
owner: curroga
sources:
  - package.json
  - docker-compose.yml
  - server.js
  - db/uri.js
  - config/index.js
  - routes/index.routes.js
  - vitest.config.mjs
  - ../.github/workflows/server.yml
verified: 5b04d6c
status: current
---

# Puesta en marcha en local

Objetivo: de un clon limpio a la app funcionando en menos de 15 minutos. Los pasos base están en [Readme.md, "Cómo Ejecutar"](../../Readme.md#cómo-ejecutar); aquí se completan con lo que falta para conectar el cliente.

## Requisitos

| Herramienta | Versión | Fuente |
|---|---|---|
| Node.js | 26.15.1 (la de CI); `npm run clean:phantom-cars` necesita 22.9 o superior | `.github/workflows/server.yml` en la raíz del repositorio (`node-version-file: .nvmrc`); `Readme.md`, "Limpiar coches fantasma". `package.json` declara `engines.node: ^26.15.1`. |
| Docker con Compose | TBD (owner: curroga) | `docker-compose.yml` |
| MongoDB Server | 4.4 o superior, como réplica; en local, `mongo:latest` | Mínimo del driver `mongodb` 7 que usa Mongoose 9; `docker-compose.yml` |
| Cliente (opcional) | Node 26.15.1 | [`netlify.toml`](../../../client/netlify.toml) y CI del cliente |

## Pasos

```bash
# 1. Dependencias
npm install

# 2. MongoDB local como réplica de un nodo (rs0), solo en 127.0.0.1:27017
docker compose up -d
docker compose ps        # espera a que mongodb aparezca como "healthy"

# 3. Variables: crea env/.env con al menos TOKEN_SECRET (ver config.md).
#    MONGODB_URI, PORT y ORIGIN son opcionales en local.

# 4. API con recarga automática
npm run dev
```

El [ejemplo sin secretos y los valores por defecto](config.md#ejemplo-sin-secretos) están en `config.md`. La primera vez, el healthcheck de Docker inicia la réplica (`rs.initiate()` en `docker-compose.yml`).

Para usar el cliente ([`client/`](../../../client/)), arráncalo con `npm run dev` en su carpeta. Vite usa el puerto 3000, el origen que acepta la API por defecto. El cliente ya apunta a `http://localhost:5005/api`.

## Comprobar que funciona

- La consola muestra `Connected to Mongo! Database name: "el-gorrilla-server"` (`db/index.js`) y `Server listening on http://localhost:5005` (`server.js`, o el `PORT` que hayas puesto).
- `curl http://localhost:5005/api` responde `"All good in here"` (`routes/index.routes.js`).
- `curl http://localhost:5005/api/salud` responde `{"estado":"ok","mongo":"conectado"}` cuando MongoDB está conectado.
- `npm run test:run` pasa la suite; no necesita Docker ni `env/.env` porque levanta su propio MongoDB en memoria (`tests/setup.mjs`). La primera vez descarga el binario de MongoDB (`vitest.config.mjs`, comentario de `hookTimeout`).
- No hay usuarios de prueba: regístrate con `POST /api/auth/signup`. Para tener un admin, cambia `role` a `"admin"` en `mongosh` (no hay endpoint para ello; ver [auth.md](../security/auth.md)).

## Problemas habituales

| Síntoma | Solución |
|---|---|
| El cliente no llega a la API | Si cambias `PORT`, ajusta `VITE_SERVER_URL` en el cliente al mismo puerto y conserva el sufijo `/api` ([config.md](config.md)). |
| `No se puede iniciar el servidor: define la variable de entorno TOKEN_SECRET.` | Define `TOKEN_SECRET`: falta o está vacía ([config.md](config.md)). |
| `No se puede iniciar el servidor: TOKEN_SECRET debe tener al menos 32 bytes en UTF-8.` | Configura una clave aleatoria de al menos 32 bytes en UTF-8 ([config.md](config.md)). |
| Node indica que no encuentra `env/.env` con `npm start` o `npm run dev` | Ambos scripts requieren el archivo (`--env-file`). Si falta, Node se detiene antes de ejecutar el servidor. Consulta el [ejemplo de configuración](config.md#ejemplo-sin-secretos). |
| Error de CORS en el navegador | El cliente no se sirve desde `ORIGIN` (por defecto `http://localhost:3000`, `config/index.js`). |
| La API sale con código 1 y `No se puede crear el índice único: hay usuarios duplicados` | Base de datos antigua con usuarios repetidos: [runbook](runbooks/usuarios-duplicados.md). |
| Aparcar o borrar un coche devuelve 500 y la consola habla de transacciones o *replica set* | MongoDB no es una réplica. Usa el `docker-compose.yml` del repositorio o una URI de réplica ([ADR 0001](../adr/0001-replica-set-y-transacciones.md)). |
| `docker compose ps` no llega a `healthy` | Revisa `docker compose logs mongodb`; el healthcheck reintenta 20 veces cada 5 s (`docker-compose.yml`). Si venías del volumen `mongo-data` antiguo con usuario `root`, los datos se conservan y la réplica arranca sin autenticación (`Readme.md`). |

> Inferred: el error exacto de Node cuando falta `env/.env` y el de MongoDB cuando no es una réplica no se han reproducido para este documento.

## Open questions

- ¿Qué versión mínima de Docker/Compose se soporta? (owner: curroga)
