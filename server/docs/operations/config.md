---
title: Configuración
owner: curroga
sources:
  - package.json
  - server.js
  - db/uri.js
  - config/index.js
  - middlewares/auth.middlewares.js
  - middlewares/loginThrottle.js
  - middlewares/limitador.js
  - routes/auth.routes.js
  - tests/setup.mjs
verified: 5b04d6c
status: current
---

# Configuración

La API se configura solo con variables de entorno; no hay *feature flags*. Los scripts de `package.json` las cargan del archivo `env/.env` con la opción `--env-file` de Node:

| Script | Carga | Si falta `env/.env` |
|---|---|---|
| `npm start` | `node --env-file-if-exists=env/.env server.js` | Opcional: usa las variables del entorno (así arranca en un hosting) |
| `npm run dev` | `node --watch --env-file-if-exists=env/.env server.js` | Opcional: usa las variables del entorno |
| `npm run clean:phantom-cars` | `node --env-file-if-exists=env/.env scripts/clean-phantom-cars.js` | Opcional: usa los valores por defecto |
| `npm test`, `npm run test:run` | Ninguno: `tests/setup.mjs` fija `MONGODB_URI` (MongoDB en memoria) y `TOKEN_SECRET` | — |

Si falta `env/.env`, Node avisa `env/.env not found. Continuing without it.` y sigue con las variables del entorno: así se configura en un hosting. Si el archivo existe, sus valores no sustituyen a las variables que ya estén definidas en el entorno. El servidor sale con código 1 antes de cargar la aplicación o conectarse a MongoDB si `TOKEN_SECRET` falta, está vacía o tiene menos de 32 bytes en UTF-8. El [catálogo de errores](errors.md#errores-de-arranque) recoge los mensajes.

## Ejemplo sin secretos

La plantilla se muestra aquí en lugar de incluir un archivo de entorno en el repositorio:

```text
MONGODB_URI=
TOKEN_SECRET=
PORT=5005
ORIGIN=http://localhost:3000
```

Configura en privado una `TOKEN_SECRET` aleatoria de al menos 32 bytes en UTF-8 antes de arrancar. Si `MONGODB_URI` queda vacía, se usa la conexión local por defecto.

## Variables

| Variable | Por defecto | Efecto | Necesaria en | ¿Secreta? | Se lee en |
|---|---|---|---|---|---|
| `TOKEN_SECRET` | — (ninguno) | Secreto HS256 con que se firman y verifican los JWT. Para arrancar debe tener al menos 32 bytes en UTF-8. Cambiarla invalida todos los tokens emitidos. | Todos los entornos | Sí | `server.js`, `middlewares/auth.middlewares.js:isAuthenticated`, `routes/auth.routes.js` (`POST /login`) |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/el-gorrilla-server?directConnection=true` (la réplica local de `docker-compose.yml`) | Base de datos. Tiene que ser una réplica (*replica set*) porque la API usa transacciones ([ADR 0001](../adr/0001-replica-set-y-transacciones.md)). | Fuera de local | Sí, si incluye usuario y contraseña | `db/uri.js` (lo usan `db/index.js` y `scripts/clean-phantom-cars.js`) |
| `PORT` | `5005` | Puerto HTTP de la API. | Opcional | No | `server.js` |
| `ORIGIN` | `http://localhost:3000` | Orígenes aceptados por CORS (las URL del cliente), separados por comas; se ignoran los espacios y la barra final. Ejemplo: `https://el-gorrilla.netlify.app,https://deploy-preview-7--el-gorrilla.netlify.app`. Al definirla, deja de aceptarse `http://localhost:3000` salvo que esté en la lista. Coincide con el puerto de Vite del cliente (`server.port: 3000` en [`vite.config.js`](../../../client/vite.config.js)). | Fuera de local | No | `config/index.js` (`ORIGENES`) |
| `TRUST_PROXY` | `0` | Número de proxies de confianza delante de la API (`app.set("trust proxy", n)`). Con `0` se ignora `X-Forwarded-For` y la IP del cliente es la del socket, así nadie puede falsearla. Detrás del proxy de un hosting (Fly.io, Render…) pon `1` para que los límites por IP usen la IP real del usuario. Si no es un entero ≥ 0, el servidor sale con código 1 antes de cargar la aplicación: `No se puede iniciar el servidor: TRUST_PROXY debe ser el número de proxies de confianza (0, 1, 2…).` | Detrás de un proxy | No | `config/proxy.js` (lo usan `server.js` y `config/index.js`) |

Configuración fija en código (no se cambia por entorno): `morgan("dev")` (`config/index.js`); caducidad del token `3h` (`routes/auth.routes.js`).

## Cabeceras de seguridad

`config/index.js` las pone en todas las respuestas, también en errores, preflights de CORS y el mapa en directo (SSE), y quita `X-Powered-By`. No se configuran por entorno (`tests/cabeceras.test.mjs`).

| Cabecera | Valor | Dónde |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | Toda la API |
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'` | Toda la API: solo devuelve datos |
| `Referrer-Policy` | `no-referrer` | Toda la API |
| `Cache-Control` | `no-store` | `/api/auth`: tokens y datos de la cuenta |

Las de la web (CSP del sitio, HSTS…) se definen en [`netlify.toml`](../../../client/netlify.toml).

## Límite de inicio de sesión (demo)

`POST /api/auth/login` permite 10 fallos de credenciales por IP en una ventana de 15 minutos desde el primero. Después responde `429` hasta que termina la ventana; ni un inicio de sesión correcto ni un `429` incrementan el contador o renuevan la ventana. Quienes compartan una red con la misma IP visible también comparten el límite temporal. Cada validación en curso reserva un intento: si entre fallos y validaciones se alcanza el límite, las nuevas peticiones reciben `429`. Al terminar se libera la reserva y solo se contabilizan los fallos de credenciales.

El contador está en memoria, caduca por IP y se pierde al reiniciar, así que sirve para un solo proceso. La IP es `req.ip`: con `TRUST_PROXY=0` (por defecto) es la del socket y se ignoran las cabeceras reenviadas; detrás del proxy de un hosting hay que poner `TRUST_PROXY=1` para que cada usuario tenga su propio límite. Si no, todas las conexiones llegarían desde la IP del proxy y compartirían el límite. El mismo criterio vale para las conexiones del mapa en directo.

## Límite de registros

`POST /api/auth/signup` admite 10 intentos por IP (`req.ip`) y hora; después responde `429`. Solo cuentan los registros creados y los `409`. Cada petición que pasa las validaciones de formato reserva un intento antes de consultar la base de datos y de calcular el hash, así que las peticiones simultáneas no superan el límite; un error inesperado (por ejemplo, la base de datos caída) libera la reserva. Los rechazados no cuentan ni alargan la espera. Cada intento caduca una hora después de contarse.

El contador está en memoria (`middlewares/limitador.js`): es de un solo proceso, se pierde al reiniciar y olvida las IP inactivas. Como en el inicio de sesión, quienes comparten IP comparten el límite y detrás de un proxy hay que fijar `TRUST_PROXY`.

## Límite de contraseñas incorrectas

`PATCH /api/auth/password` y `DELETE /api/auth/me` comparten 10 contraseñas incorrectas por usuario en 15 minutos; después responden `429` sin calcular bcrypt. Cada petición válida reserva un intento antes de comprobar la contraseña, así que las simultáneas no superan el límite; solo cuentan los fallos (un acierto o un error inesperado libera la reserva, y un acierto no borra los fallos anteriores). Usa el mismo contador en memoria (`middlewares/limitador.js`) y es independiente del límite de inicio de sesión.

## Límite de movimientos al aparcar

Aparcar y liberar (`POST` y `DELETE /api/calle/:calleId/coches/:cocheId`) comparten 20 movimientos por usuario en 10 minutos; después responden `429` sin cambiar datos ni escribir eventos. Solo cuentan los que cambian algo y, mientras se procesan, los que están en curso: repetir el aparcamiento, un `404` o un fallo no gastan movimientos. Con el límite alcanzado se rechaza cualquier petición de ese usuario, también la que no cambiaría nada. Un administrador siempre puede liberar plazas: esas liberaciones ni se limitan ni cuentan. Usa el mismo contador en memoria que los registros (`middlewares/limitador.js`).

## Puerto por defecto del cliente

El cliente llama por defecto a `http://localhost:5005/api` (`VITE_SERVER_URL || "http://localhost:5005/api"` en [`src/services/config.service.js`](../../../client/src/services/config.service.js)), el mismo puerto `5005` en que escucha la API por defecto (`server.js`). Con los valores por defecto de `client/` y `server/` funcionan juntos en local. Si cambias `PORT`, define en el cliente `VITE_SERVER_URL=http://localhost:<PORT>/api`.

Quién cambia cada variable en cada entorno: TBD (owner: curroga); solo existe el entorno local. Valores previstos para producción (contenedor de `Dockerfile`, Atlas, Netlify): [deployment.md](../architecture/deployment.md#variables-en-producción).

## Open questions

- ~~¿Qué puerto por defecto debe quedar, 5000 o 5005?~~ Resuelto: queda **5005**; el cliente cambió su valor por defecto (fase 1, pulido S5). Sustituye la decisión anterior de quedarse con el 5000 ([#21](https://github.com/curroga/el-gorrilla-server/issues/21)).
- ¿Dónde se guardarán `TOKEN_SECRET` y `MONGODB_URI` en producción? Como secretos del hosting, que está sin elegir. (owner: curroga)
