---
title: Modelo de amenazas (STRIDE)
owner: curroga
sources:
  - config/index.js
  - middlewares/auth.middlewares.js
  - middlewares/loginThrottle.js
  - routes/**
  - error-handling/index.js
  - db/**
  - docker-compose.yml
  - server.js
  - services/cambiosPublicos.js
verified: 5b04d6c
status: current
---

# Modelo de amenazas

Fronteras de confianza (de [c4-containers.md](../architecture/c4-containers.md)) y, para cada una, STRIDE. La API no está desplegada ([deployment.md](../architecture/deployment.md)): las amenazas de red de producción (TLS, proxy) quedan abiertas.

```mermaid
flowchart LR
    browser["Navegador<br/>SPA + localStorage"]
    api["API Express"]
    db[("MongoDB")]
    op(["Operador"])
    browser -->|"F1: Internet, Bearer JWT"| api
    api -->|"F2: MONGODB_URI"| db
    op -->|"F3: scripts y mongosh"| db
```

| Frontera | Amenaza (STRIDE) | Ejemplo | Mitigación en el código | Hueco / acción |
|---|---|---|---|---|
| F1 Navegador → API | Spoofing | Robo del token de `localStorage` por un script inyectado (XSS) en el origen del cliente y reutilización | Token con caducidad de 3 h (`routes/auth.routes.js`); firma HS256 verificada (`isAuthenticated`) | El token es legible por JavaScript ([ADR 0003](../adr/0003-jwt-en-localstorage-con-cabecera-bearer.md)); no hay revocación al cerrar sesión, pero cambiar la contraseña invalida todos los tokens anteriores ([auth.md](auth.md#cerrar-las-demás-sesiones)) |
| F1 | Spoofing | Quien roba un token intenta quedarse con la cuenta o borrarla | Cambiar la contraseña y borrar la cuenta exigen la actual; 10 fallos por usuario en 15 minutos, reservados antes de bcrypt, y después `429` (`routes/auth.routes.js`, `tests/limite-contrasena.test.mjs`) | Contador en memoria de un solo proceso. Con un token robado se puede gastar el límite del dueño durante 15 minutos |
| F1 | Spoofing | Fuerza bruta de contraseñas contra `POST /api/auth/login` | Mismo mensaje y trabajo bcrypt para usuario inexistente y contraseña errónea con los costes que genera el proyecto (12, 10 y 4); tras 10 fallos por IP en 15 minutos, devuelve `429` | Un solo proceso (contador en memoria). Quienes compartan IP comparten el límite. Detrás de un proxy hay que fijar `TRUST_PROXY` (ver [config.md](../operations/config.md)); sin él, todos los usuarios compartirían la IP del proxy. |
| F1 | Denial of service | Un robot crea miles de cuentas o coches: satura bcrypt y la base de datos y le da cuentas para falsear el mapa | `POST /api/auth/signup`: 10 registros (creados o `409`) por IP y hora, reservados antes de la consulta y de bcrypt, y longitudes máximas; un error inesperado no gasta el límite. `POST /api/car`: 10 coches por usuario, también con altas simultáneas; `modelo` 50 y `color` 30 caracteres (`tests/limites-registro.test.mjs`, `tests/cars.test.mjs`) | Contador en memoria de un solo proceso. Un atacante con muchas IP (o un rango IPv6) consigue más intentos; quienes comparten IP los comparten. Crear y borrar coches en bucle no tiene límite |
| F1 | Denial of service | El único administrador borra su cuenta y nadie puede gestionar las calles | `409`, también si dos administradores se borran a la vez (`routes/auth.routes.js`, `tests/borrar-cuenta.test.mjs`) | Un cambio manual en MongoDB no lo comprueba |
| F1 | Information disclosure | Quedan coches o eventos de una persona que ha borrado su cuenta | Todo se borra en una transacción que choca con las operaciones simultáneas del usuario ([flujo](../features/auth/flows.md#borrar-la-cuenta-delete-apiauthme)) | Las copias de seguridad de la base de datos conservan los datos hasta que caduquen. TBD (owner: curroga) |
| F1 | Spoofing | Token forjado con otro secreto o `alg` distinto | `algorithms: ["HS256"]`; probado con un token firmado con otro secreto (`tests/calle.test.mjs`) | Si `TOKEN_SECRET` falta o no alcanza 32 bytes en UTF-8, `server.js` detiene el arranque antes de cargar la aplicación ([config.md](../operations/config.md)) |
| F1 | Tampering | Inyección de operadores de MongoDB en login o registro (`{"$gt": ""}`) | Comprobación `typeof ... !== "string"` (`routes/auth.routes.js`) | Las demás rutas filtran por ids de la URL y del token; los campos del cuerpo pasan por el esquema de Mongoose, que rechaza un tipo equivocado con 400 ([errors.md](../operations/errors.md)) |
| F1 | Tampering | Enviar `role: "admin"` al registrarse o en la petición | El registro ignora `role`; tras validar el token se consulta el rol vigente de la cuenta | — |
| F1 | Tampering | Enviar `numOcupados`/`numLibres` o el `owner` de un coche | Se ignoran: se calculan o se toman del token (`routes/calle.routes.js`, `routes/cars.routes.js`) | — |
| F1 | Tampering | Añadir a favoritos un id de calle que no existe | `POST /api/calle/favoritos/:calleId` exige un id válido (400) y una calle existente (404); escribe la calle en la misma transacción para coordinarse con el borrado | Los ids huérfanos anteriores al cambio se siguen filtrando al listar; no se migran |
| F1 | Repudiation | Un admin borra una calle o libera un coche ajeno y no queda rastro de quién | Solo `morgan("dev")` registra método, ruta y estado (`config/index.js`) | Sin registro de auditoría con el usuario. TBD (owner: curroga) |
| F1 | Information disclosure | Datos de coches ajenos en calles privadas | Lista, detalle y favoritos muestran solo coches propios. Para retirar coches ajenos, el administrador recibe su id, modelo, color y matrícula parcial, nunca el propietario. | Los dos últimos caracteres pueden coincidir; las matrículas de hasta dos caracteres se ocultan por completo. Ver [data-classification.md](data-classification.md) |
| F1 | Information disclosure | Mensajes de error internos en la respuesta | El manejador central responde mensajes genéricos y nunca el texto de Mongoose (`error-handling/index.js`, `models/messages.js`) | — |
| F1 | Information disclosure | Contraseñas u otros datos enviados que acaban en los registros del servidor (p. ej. un login con JSON mal formado) | El registro de errores solo escribe método, ruta, nombre, tipo o código, campos afectados y, si es inesperado, la pila; nunca el cuerpo, los valores ni el mensaje del error ([errors.md](../operations/errors.md#registro-de-errores), `tests/registro-errores.test.mjs`) | `morgan("dev")` escribe la URL completa: no se deben enviar datos sensibles en la *query* |
| F1 | Information disclosure | Una respuesta con el token o los datos de la cuenta queda en la caché del navegador o de un proxy, o una respuesta de la API se interpreta como página o se incrusta en otra | `Cache-Control: no-store` en `/api/auth`; en toda la API `nosniff`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` y `Referrer-Policy: no-referrer`, sin `X-Powered-By` (`config/index.js`, `tests/cabeceras.test.mjs`) | HTTPS y HSTS de la API dependen del proxy del hosting |
| F1 | Information disclosure | El email viaja en el payload del token, que no está cifrado (solo firmado) | — | Aceptado en [ADR 0003](../adr/0003-jwt-en-localstorage-con-cabecera-bearer.md) |
| F1 | Information disclosure | Otro sitio web lee respuestas de la API desde el navegador | CORS solo con los orígenes de `ORIGIN` (lista separada por comas) o `http://localhost:3000` (`config/index.js`) | CORS no protege de clientes que no son navegadores; con el token, cualquiera puede llamar a la API |
| F1 | Tampering | Una cuenta manda avisos repetidos (`huecos_vistos`, `habia_sitio`, `no_habia_sitio`) o aparca y libera en bucle para inventar huecos o hundir la base histórica de una calle (advisories R1-001, R1-002) | `POST /api/calle/:calleId/eventos` responde `429` "Ya has avisado hace poco en esta calle" si el mismo usuario repite el mismo `tipo` en la misma calle en menos de 10 min, sin guardar nada (`routes/calle.routes.js`). El cálculo cuenta a cada usuario una vez por calle en los niveles 1/1b (su último aviso) y una llegada por día y hora local en la base histórica (`services/disponibilidad.js`, [límites](../features/calles/disponibilidad.md#límites-por-usuario-s14)) | **Riesgo residual:** varias cuentas (el registro solo se limita por IP) siguen pudiendo dirigir la señal de una calle. Dos peticiones simultáneas pueden saltarse el `429` (comprobar y guardar no es atómico), pero cuentan una vez. Sin límite global de peticiones. TBD (owner: curroga) |
| F1 | Tampering / Denial of service | Una cuenta aparca y libera en bucle para hacer desaparecer los huecos avisados por otros vecinos o para ralentizar el mapa con eventos y avisos en tiempo real | 20 movimientos por usuario en 10 minutos entre aparcar y liberar (`429`, sin cambios ni eventos; un admin siempre puede liberar) y como mucho un `hueco_libre` de otros vecinos consumido por usuario y calle cada 15 min (`routes/calle.routes.js`, `services/disponibilidad.js`, `tests/limites-aparcar.test.mjs`) | Contador en memoria de un solo proceso. Varias cuentas coordinadas consumen un hueco cada una |
| F1 | Information disclosure | Un visitante sin login lee el mapa público (`GET /api/calle/publico`) | Solo devuelve `_id`, `name`, `positionMarker`, `disponibilidad`, `historico` y, si la calle lo tiene, `trazado`; tests de conjunto exacto de claves con y sin token (`tests/publico.test.mjs`). Ver [data-classification.md](data-classification.md#qué-es-público-s7) | `minutos` desde un `hueco_libre` dice que alguien liberó un coche hace N min, sin decir quién |
| F1 | Denial of service | Muchas peticiones a `GET /api/calle/publico`, abierto a cualquiera | Una consulta de calles y **una** de eventos por petición, ambas `lean()` con proyección; los eventos se limitan a las últimas 8 semanas de las calles que existen, con el índice `{calle, fecha}` (advisory R4-001) | Sin caché ni límite de peticiones; el coste crece con los eventos de 8 semanas de todas las calles. TBD (owner: curroga) |
| F1 | Information disclosure | Un visitante sin login escucha `GET /api/calle/publico/cambios` (SSE) para saber qué calle cambia y cuándo | Cada aviso es exactamente `event: cambio` con `data: {}`: sin ids de calle o usuario, tipo de evento, fechas, coches ni campos de documentos; el change stream proyecta solo `_id` y `operationType` y no se reenvía (`services/cambiosPublicos.js`, `tests/cambios.test.mjs`). El cliente relee `GET /api/calle/publico`, que mantiene sus claves públicas | El instante del aviso dice que algo cambió en alguna calle (agrupado a 1 por segundo), no qué ni quién |
| F1 | Denial of service | Abrir muchas conexiones SSE a `GET /api/calle/publico/cambios` para agotar sockets o memoria | 5 conexiones simultáneas por IP (`req.ip`: la del socket, o la real del cliente detrás de un proxy con `TRUST_PROXY`) y 500 en total, `429` por encima; al cerrar se libera el hueco y sus temporizadores; un solo change stream por proceso, abierto solo con suscriptores; avisos agrupados (1 por segundo y suscriptor) ([ADR 0005](../adr/0005-change-stream-y-sse-para-el-mapa.md)) | Muchas IPs (o IPv6) pueden ocupar las 500 y dejar fuera a visitantes legítimos (el mapa sigue funcionando sin avisos). Quienes comparten IP comparten el límite. Detrás de un proxy hay que fijar `TRUST_PROXY` al número de proxies; un valor mayor del real permitiría falsear la IP con `X-Forwarded-For`. |
| F1 | Denial of service | Muchas peticiones a `GET /api/calle`, que carga todas las calles y sus coches antes de filtrar la respuesta | — | Sin paginación ni límite de peticiones ([nfr.md](../architecture/nfr.md)) |
| F1 | Elevation of privilege | Un usuario gestiona calles o toca coches ajenos | `isAdmin` en `POST`/`PATCH`/`DELETE` de calles; filtro por `owner` en coches y aparcamiento ([auth.md](auth.md)) | El cambio de rol se aplica en la siguiente petición protegida |
| F2 API → MongoDB | Spoofing / Tampering | Acceso a la base de datos sin credenciales | En local solo escucha en `127.0.0.1` (`docker-compose.yml`) | La réplica local no tiene autenticación; producción: TBD (owner: curroga) |
| F2 | Tampering | Escrituras a medias al aparcar, mover, liberar, borrar un coche, una calle o una cuenta | Transacciones ([ADR 0001](../adr/0001-replica-set-y-transacciones.md)); al borrar una calle se eliminan sus referencias de favoritos y se rechaza con 409 si hay coches aparcados | — |
| F2 | Denial of service | Base de datos con usuarios duplicados impide crear el índice único | El servidor no arranca y explica la causa (`db/index.js`, `server.js`) | [Runbook](../operations/runbooks/usuarios-duplicados.md) |
| F3 Operador → MongoDB | Tampering | El script de limpieza quita datos válidos | Por defecto solo simula; `--apply` para escribir; idempotente (`scripts/clean-phantom-cars.js`) | [Runbook](../operations/runbooks/coches-fantasma.md) |

S Spoofing · T Tampering · R Repudiation · I Information disclosure · D Denial of service · E Elevation of privilege.

## Open questions

- ¿Se moverá el token a una cookie `HttpOnly` o se acepta el riesgo de `localStorage`? (owner: curroga)
- ¿Hace falta auditar las acciones de admin? (owner: curroga)
- ¿Límite de peticiones (por IP o por cuenta) y caché para `GET /api/calle/publico` y `POST /api/calle/:calleId/eventos` antes de producción? (owner: curroga)
- ¿Qué protección de red (TLS, proxy, autenticación de MongoDB) tendrá producción? (owner: curroga)
