---
title: Cliente — configuración
owner: curroga
sources:
  - src/services/config.service.js
  - src/utils/zona.js
  - vite.config.js
  - netlify.toml
  - .gitignore
verified: 580de48
status: current
---

# Configuración

El cliente tiene dos variables de entorno, las dos de compilación. La configuración del servidor (`PORT`, `ORIGIN`, base de datos, JWT) está en la [configuración del servidor](../../../server/docs/operations/config.md).

| Variable / ajuste | Valor por defecto | Efecto | Necesaria en | ¿Secreta? | Se lee en |
|---|---|---|---|---|---|
| `VITE_SERVER_URL` | `http://localhost:5005/api` | `baseURL` de todas las llamadas a la API | producción (en local, solo si el servidor no escucha en el puerto 5005) | no | `src/services/config.service.js:service` |
| `VITE_ZONA` | sin valor | nombre del sitio que cubre la app, por ejemplo `Utrera` ([abajo](#vite_zona)) | opcional | no | `src/utils/zona.js:conZona` |
| Puerto del servidor de desarrollo | `3000`, abre el navegador (`open: true`) | URL local de la SPA | local | no | `vite.config.js:server` |
| Directorio de build | `build` | salida de `vite build`, publicada por Netlify | build | no | `vite.config.js:build.outDir`, `netlify.toml:[build].publish` |
| Versión de Node en Netlify | `26.15.1` | Node del build en Netlify | build | no | `netlify.toml:[build.environment].NODE_VERSION` |

> Inferred: ninguna es secreta: Vite inserta las variables `VITE_*` en el bundle que descarga el navegador. No pongas nunca un secreto en una variable `VITE_*`.

Cómo definirlas: en un fichero `.env` en la raíz (lo indica `README.md`, y `.gitignore` excluye `.env` y `.env.*.local`) o en el entorno del proceso al lanzar Vite.

### `VITE_ZONA`

Las calles no guardan a qué pueblo o barrio pertenecen, así que el nombre se fija al compilar. Cambiarlo exige otro build.

| Con `VITE_ZONA=Utrera` | Sin ella (o en blanco) |
|---|---|
| «Buscar calle en Utrera» | «Buscar calle» |
| «Calles de Utrera» | «Calles» |
| «6 calles de Utrera, por probabilidad» | «6 calles, por probabilidad» |
| «Mapa de Utrera» (nombre accesible del mapa) | «Mapa de calles» |

Sin la variable no falla nada: los textos no nombran ningún sitio, porque es mejor callar que decir uno equivocado.

### `VITE_SERVER_URL` en producción

- El valor es la URL de la API **con `/api` al final**: `https://<api>/api`. La URL es TBD (owner: curroga) hasta que se elija el hosting.
- Vite la inserta en el bundle al construir, así que se define en las variables de build de Netlify y cada cambio exige volver a desplegar el sitio.
- Tiene que ser `https:`: la política de seguridad (`connect-src` en `netlify.toml`) bloquea cualquier otra dirección. Ver [cabeceras de seguridad](../architecture/deployment.md#cabeceras-de-seguridad).
- Mientras no esté definida, el cliente publicado llama a `http://localhost:5005/api` y no tiene API.

Ver [despliegue](../architecture/deployment.md).

## Estado del navegador

No es configuración, pero afecta al comportamiento: el token de sesión se guarda en `localStorage` bajo la clave `authToken` (`src/components/Login.jsx:handleLogin`), lo lee el interceptor de `src/services/config.service.js` y lo borra `cerrarSesion` (`src/context/auth.context.js`). El dispositivo guarda además el tema (`gorrilla-tema`) y si se cerró el aviso de bienvenida (`mapa-aviso-cerrado`). La ubicación no se guarda nunca. Cambiar la contraseña sustituye el token y borrar la cuenta lo elimina junto con `mapa-pregunta-huecos:<id>` (`src/components/profile/TuCuenta.jsx`). La decisión de guardar el JWT en `localStorage` está en los [ADR del servidor](../../../server/docs/adr/).

## Hallazgos: valores por defecto entre cliente y servidor

| Ajuste | Cliente | Servidor | Resultado sin configurar nada |
|---|---|---|---|
| Puerto de la API | `baseURL` por defecto `http://localhost:5005/api` (`src/services/config.service.js`) | `PORT` por defecto `5005` (`server/server.js`) | Coinciden: cliente y servidor funcionan juntos en local sin definir `VITE_SERVER_URL`. |
| Origen permitido por CORS | la SPA se sirve en `http://localhost:3000` (`vite.config.js:server.port`) | `ORIGIN` por defecto `http://localhost:3000` (`server/config/index.js:FRONTEND_URL`) | Coinciden. |

`vite.config.js` fija `server.strictPort: true`: si el puerto 3000 está ocupado, `npm run dev` se detiene con «Port 3000 is already in use» en vez de arrancar en otro puerto que el servidor rechazaría por CORS (`ORIGIN` es `http://localhost:3000`). Libera el puerto o cambia `server.port` y `ORIGIN` a la vez.

- `CLAUDE.md` («Environment Setup») menciona `REACT_APP_SERVER_URL`, que el código ya no lee.

## Open questions

- ~~¿Cuál de los dos puertos por defecto cambia, el del cliente (5000) o el del servidor (5005)?~~ Resuelto: el cliente pasa a `http://localhost:5005/api`, el `PORT` por defecto del servidor (fase 1, pulido S5). Sustituye la decisión anterior de quedarse con el 5000 ([el-gorrilla-server#21](https://github.com/curroga/el-gorrilla-server/issues/21)).
- URL de la API en producción (`VITE_SERVER_URL` será esa URL con `/api`). (owner: curroga)
