---
title: Cliente — configuración
owner: curroga
sources:
  - src/services/config.service.js
  - vite.config.js
  - netlify.toml
  - .gitignore
verified: 580de48
status: current
---

# Configuración

El cliente tiene una sola variable de entorno. La configuración del servidor (`PORT`, `ORIGIN`, base de datos, JWT) está en la [configuración del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/operations/config.md).

| Variable / ajuste | Valor por defecto | Efecto | Necesaria en | ¿Secreta? | Se lee en |
|---|---|---|---|---|---|
| `VITE_SERVER_URL` | `http://localhost:5000/api` | `baseURL` de todas las llamadas a la API | producción (en local, si el servidor no escucha en el puerto 5000) | no | `src/services/config.service.js:service` |
| Puerto del servidor de desarrollo | `3000`, abre el navegador (`open: true`) | URL local de la SPA | local | no | `vite.config.js:server` |
| Directorio de build | `build` | salida de `vite build`, publicada por Netlify | build | no | `vite.config.js:build.outDir`, `netlify.toml:[build].publish` |
| Versión de Node en Netlify | `24` | Node del build en Netlify | build | no | `netlify.toml:[build.environment].NODE_VERSION` |

> Inferred: `VITE_SERVER_URL` no es secreta: Vite inserta las variables `VITE_*` en el bundle que descarga el navegador. No pongas nunca un secreto en una variable `VITE_*`.

Cómo definirla: en un fichero `.env` en la raíz (lo indica `README.md`, y `.gitignore` excluye `.env` y `.env.*.local`) o en el entorno del proceso al lanzar Vite. El valor de producción es TBD (owner: curroga), ver [despliegue](../architecture/deployment.md).

## Estado del navegador

No es configuración, pero afecta al comportamiento: el token de sesión se guarda en `localStorage` bajo la clave `authToken` (`src/components/Login.jsx:handleLogin`), lo lee el interceptor de `src/services/config.service.js` y lo borra `src/components/shell/AppShell.jsx:handleLogout`. La decisión de guardar el JWT en `localStorage` está en los [ADR del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/adr/).

## Hallazgos: valores por defecto entre cliente y servidor

| Ajuste | Cliente | Servidor | Resultado sin configurar nada |
|---|---|---|---|
| Puerto de la API | `baseURL` por defecto `http://localhost:5000/api` (`src/services/config.service.js`) | `PORT` por defecto `5005` (`el-gorrilla-server/server.js`) | **No coinciden**: el cliente llama al puerto 5000 y el servidor escucha en el 5005; todas las peticiones fallan con error de red. Arréglalo con `VITE_SERVER_URL=http://localhost:5005/api` (ver [puesta en marcha](local-setup.md)) o cambiando uno de los dos valores por defecto. |
| Origen permitido por CORS | la SPA se sirve en `http://localhost:3000` (`vite.config.js:server.port`) | `ORIGIN` por defecto `http://localhost:3000` (`el-gorrilla-server/config/index.js:FRONTEND_URL`) | Coinciden. |

> Inferred: `vite.config.js` no fija `server.strictPort`, así que si el puerto 3000 está ocupado Vite arranca en otro puerto y el servidor rechazará las peticiones por CORS mientras `ORIGIN` siga en `http://localhost:3000`.

- `CLAUDE.md` («Environment Setup») menciona `REACT_APP_SERVER_URL`, que el código ya no lee.

## Open questions

- ~~¿Cuál de los dos puertos por defecto cambia, el del cliente (5000) o el del servidor (5005)?~~ Decidido: se queda **5000**; cambia el `PORT` por defecto del servidor ([el-gorrilla-server#21](https://github.com/curroga/el-gorrilla-server/issues/21)). El cliente no cambia.
- Valor de `VITE_SERVER_URL` en producción. (owner: curroga)
