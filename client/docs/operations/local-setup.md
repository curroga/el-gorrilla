---
title: Cliente — puesta en marcha local
owner: curroga
sources:
  - package.json
  - vite.config.js
  - src/services/config.service.js
  - src/test/**
  - ../.github/workflows/client.yml
verified: 580de48
status: current
---

# Puesta en marcha local

Objetivo: de un clon limpio a la SPA funcionando contra la API local en menos de 15 minutos.

## Requisitos

- Node.js 24 con npm 11: es la versión de la CI (`.github/workflows/client.yml` en la raíz del repositorio, `node-version: 24`) y de Netlify (`netlify.toml`). Según el comentario del workflow, npm 10 (Node 22) falla al resolver las peer dependencies. El repositorio no tiene `.nvmrc` ni campo `engines`.
- La API (`server/`) arrancada en local: sigue la [puesta en marcha del servidor](../../../server/docs/operations/local-setup.md).

## Pasos

```bash
# 1. Instala las versiones exactas de package-lock.json (igual que la CI)
npm ci

# 2. Arranca el servidor de desarrollo (llama a la API en http://localhost:5005/api)
npm run dev
```

El paso 2 no necesita `VITE_SERVER_URL`: el valor por defecto del cliente (`http://localhost:5005/api`, `src/services/config.service.js`) coincide con el `PORT` por defecto del servidor (`5005`, `server/server.js`). Si tu servidor escucha en otro puerto, define `VITE_SERVER_URL` en el entorno o en un fichero `.env` en la raíz (ignorado por `.gitignore`). Detalle en [configuración](config.md).

## Comprobar que funciona

- `npm run dev` abre `http://localhost:3000` (`vite.config.js:server.port`, `server.open`). Debes ver el formulario «Bienvenido a Gorrilla App» (`src/components/Login.jsx`).
- Regístrate en `/signup` e inicia sesión en `/`: tras el login llegas a `/profile` (`src/components/Login.jsx:handleLogin`). El registro siempre crea usuarios `user`; para ver las acciones de administrador (crear, editar y borrar calles) necesitas un usuario `admin` creado en el servidor, ver [auth del servidor](../../../server/docs/security/auth.md).
- Tests: `npm run test:run` (Vitest con `jsdom`, `vite.config.js:test`; setup en `src/test/setup.js`, helpers en `src/test/utils.jsx` y datos de prueba en `src/test/mocks/handlers.js`). Los tests simulan los servicios con `vi.mock`, no necesitan la API.
- Build de producción: `npm run build` (salida en `build/`) y `npm run preview` para servirlo.

## Problemas frecuentes

| Síntoma | Solución |
|---|---|
| Tras el login aparece la página «Error», o la app se queda en el spinner, y la consola muestra `Network Error` contra `localhost:5005` | La API no está arrancada o escucha en otro puerto. Arranca el servidor, o define `VITE_SERVER_URL=http://localhost:<puerto>/api` con el puerto que use y reinicia `npm run dev`. |
| La consola muestra un error de CORS | Vite arrancó en un puerto distinto de 3000 (el 3000 estaba ocupado) y el servidor solo acepta `ORIGIN` (`http://localhost:3000` por defecto). Libera el puerto 3000 o ajusta `ORIGIN` en el servidor. |
| `npm ci` falla con `Cannot read properties of null (reading 'edgesOut')` | Estás usando npm 10 (Node 22). Usa Node 24. |
| Las rutas privadas te devuelven a `/` | No hay sesión válida: `GET /auth/verify` falló (`src/context/auth.context.js:authenticaUser`). Vuelve a iniciar sesión. |

> Inferred: los síntomas de las dos primeras filas se deducen del código (`Login.jsx` navega a `/error` ante errores que no son 400/401; `CallesList` y `CarList` no salen del spinner si la petición falla); no se han reproducido.
