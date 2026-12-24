# El Gorrilla Server

## Descripción del Proyecto

"El Gorrilla" es el backend de una aplicación web diseñada para ayudar a los usuarios a encontrar plazas de aparcamiento en zonas concurridas de una ciudad. El objetivo principal es reducir el tiempo y la frustración asociados a la búsqueda de aparcamiento.

## Tech Stack

-   **Backend:** Node.js, Express.js
-   **Base de Datos:** MongoDB con Mongoose
-   **Autenticación:** JSON Web Tokens (JWT)

## Cómo Ejecutar

1.  **Instalar Dependencias:**
    ```bash
    npm install
    ```

2.  **Base de datos (réplica de MongoDB):**
    La API usa transacciones de MongoDB (aparcar/mover un coche y borrar un coche se aplican enteros o no se aplican), y MongoDB solo las permite en una réplica (*replica set*). MongoDB Atlas ya lo es: basta con usar su URI como `MONGODB_URI`.
    Hace falta MongoDB Server 4.4 o superior: es el mínimo que admite el driver `mongodb` 7 que usa Mongoose 9.
    Para desarrollo local, `docker-compose.yml` levanta una réplica de un solo nodo (`rs0`), sin usuario ni contraseña y solo accesible desde tu máquina:
    ```bash
    docker compose up -d
    docker compose ps   # espera a que mongodb aparezca como "healthy"
    ```
    La primera vez, el healthcheck inicia la réplica (`rs.initiate()`). Sin `MONGODB_URI`, la API usa `mongodb://127.0.0.1:27017/el-gorrilla-server?directConnection=true`.
    Si ya tenías el volumen `mongo-data` del setup anterior (con usuario `root`), los datos se conservan; la réplica arranca sin autenticación.

3.  **Ejecutar en Modo Desarrollo:**
    Antes de arrancar, consulta el [ejemplo de configuración sin secretos](docs/operations/config.md#ejemplo-sin-secretos). `npm run dev` y `npm start` cargan `env/.env` si existe (si no, usan las variables del entorno) y necesitan un `TOKEN_SECRET` aleatorio de al menos 32 bytes en UTF-8.
    ```bash
    npm run dev
    ```
    Esto iniciará el servidor con `node --watch`, que lo reinicia automáticamente al cambiar los archivos (no hace falta `nodemon`).

4.  **Ejecutar en Modo Producción:**
    ```bash
    npm start
    ```

5.  **Imagen Docker:**
    `Dockerfile` construye una imagen sin secretos para cualquier hosting de contenedores; las variables llegan del entorno y el chequeo de salud es `GET /api/salud` (`200` con MongoDB conectado, `503` si no). La API todavía no está desplegada: plan y variables en [docs/architecture/deployment.md](docs/architecture/deployment.md).
    ```bash
    docker build -t el-gorrilla-api .
    ```

## Endpoints de la API

A continuación se detallan los endpoints disponibles.

### Autenticación (`/api/auth`)

| Método | Ruta      | Descripción                            | Requiere Autenticación |
| :----- | :-------- | :------------------------------------- | :--------------------- |
| `POST` | `/signup` | Registra un nuevo usuario (400 si los datos no son válidos, 409 si el username o el email ya existen, 429 con más de 10 registros por IP y hora). | No                     |
| `POST` | `/login`  | Inicia sesión y devuelve un token JWT. | No                     |
| `PATCH` | `/password` | Cambia la contraseña propia con `{passwordActual, passwordNueva}` y devuelve un token nuevo; los anteriores dejan de valer. `400` si falta algo, no es texto, la nueva no cumple las reglas del registro o es igual a la actual; `403` si la actual no es correcta; `429` tras 10 contraseñas incorrectas en 15 minutos. | **Sí** |
| `DELETE` | `/me` | Borra la cuenta propia con `{password}`: el usuario, sus coches (sus plazas quedan libres) y todos sus eventos. No se puede deshacer. `200` `{message: "Cuenta borrada"}`; `400` si falta la contraseña o no es texto; `403` si no es correcta y `429` como en `/password`, con el que comparte el límite; `409` si es el único administrador. | **Sí** |
| `GET`  | `/verify` | Verifica el token y devuelve el payload con el rol vigente. | **Sí**                 |

### Calles (`/api/calle`)

| Método   | Ruta                        | Descripción                                | Requiere Autenticación | Solo Admin |
| :------- | :-------------------------- | :----------------------------------------- | :--------------------- | :--------- |
| `GET`    | `/`                         | Obtiene todas las calles.                  | **Sí**                 | No         |
| `POST`   | `/`                         | Crea una nueva calle (400 si los datos no son válidos). | **Sí**                 | **Sí**     |
| `GET`    | `/publico`                  | Mapa público, **sin login**: `[{_id, name, positionMarker, disponibilidad, historico, trazado?}]` por calle; `trazado` solo aparece en las calles que lo tienen ([niveles](docs/features/calles/disponibilidad.md)). Nunca devuelve coches, dueños, usuarios, `ocupadosExternos`, plazas ni favoritos. Ignora la cabecera `Authorization`. | No                     | No         |
| `GET`    | `/publico/cambios`          | Avisos en tiempo real del mapa público, **sin login** (Server-Sent Events): `retry: 5000`, después `event: cambio` con `data: {}` cuando cambian calles o eventos (como mucho uno por segundo) y `: latido` cada 25 s. No envía datos: el cliente vuelve a pedir `/publico`. `429` `{errorMessage: "Demasiadas conexiones de actualización. Inténtalo más tarde."}` con más de 5 conexiones por IP o 500 en total ([detalles](docs/features/calles/disponibilidad.md#avisos-en-tiempo-real-get-apicallepublicocambios)). | No                     | No         |
| `GET`    | `/:calleId`                 | Obtiene los detalles de una calle.         | **Sí**                 | No         |
| `PATCH`  | `/:calleId`                 | Actualiza una calle (400 si los datos no son válidos). | **Sí**                 | **Sí**     |
| `DELETE` | `/:calleId`                 | Elimina una calle vacía y la quita de favoritos. Con coches aparcados responde 409. | **Sí**                 | **Sí**     |
| `GET`    | `/favoritos`                | Obtiene las calles favoritas del usuario.  | **Sí**                 | No         |
| `POST`   | `/favoritos/:calleId`       | Añade una calle a favoritos (400 si el id no es válido, 404 si no existe). | **Sí**                 | No         |
| `DELETE` | `/favoritos/:calleId`       | Elimina una calle de favoritos (400 si el id no es válido). | **Sí**                 | No         |
| `POST`   | `/:calleId/coches/:cocheId` | Aparca un coche propio en la calle; si estaba en otra, lo mueve. Solo el dueño. No se bloquea aunque la calle esté llena (sin `409`). Guarda un evento `aparcado` si el coche no estaba ya en esa calle. `429` con más de 20 movimientos (aparcar y liberar) del usuario en 10 min. | **Sí**                 | No         |
| `DELETE` | `/:calleId/coches/:cocheId` | Quita un coche de una calle (liberar). El dueño o un admin. Si es el dueño y el coche estaba ahí, guarda un evento `hueco_libre`. Comparte el límite de movimientos de aparcar (`429`), salvo para un admin. | **Sí**                 | No         |
| `POST`   | `/:calleId/eventos`         | Aviso de un vecino: `{tipo:"huecos_vistos", valor:"ninguno"\|"pocos"\|"varios"}` o `{tipo:"habia_sitio"\|"no_habia_sitio"}`. `201` con el evento; `400` con otro tipo (incluidos `aparcado` y `hueco_libre`) o un `valor` no válido; `404` si la calle no existe; `429` `{errorMessage: "Ya has avisado hace poco en esta calle"}` si el mismo usuario envió el mismo tipo en esa calle en los últimos 10 min (no se guarda nada). | **Sí**                 | No         |

En `GET /`, `GET /:calleId` y `GET /favoritos`, cada usuario recibe sus propios coches aparcados. Solo un administrador recibe además coches ajenos: `{ _id, modelo, color?, matriculaParcial }`, sin propietario ni matrícula completa. `matriculaParcial` empieza por `•••` y solo añade los dos últimos caracteres si la matrícula tiene más de dos. El `_id` permite retirarlo. La proyección no cambia los contadores de ocupación.

### Coches (`/api/car`)

| Método   | Ruta      | Descripción                         | Requiere Autenticación |
| :------- | :-------- | :---------------------------------- | :--------------------- |
| `GET`    | `/`       | Obtiene todos los coches del usuario. | **Sí**                 |
| `POST`   | `/`       | Crea un nuevo coche para el usuario (400 si los datos no son válidos, 409 si ya tiene un coche con esa matrícula o ya tiene 10 coches). | **Sí**                 |
| `GET`    | `/:carId` | Obtiene los detalles de un coche.   | **Sí**                 |
| `PATCH`  | `/:carId` | Actualiza un coche (400 si los datos no son válidos, 409 si ya tiene otro coche con esa matrícula). | **Sí**                 |
| `DELETE` | `/:carId` | Elimina un coche.                   | **Sí**                 |

Si la calle o el coche no existen (o el coche no es del usuario), las rutas responden `404` con `{ "errorMessage": "Calle no encontrada" }` o `{ "errorMessage": "Coche no encontrado" }`; un id mal formado, `404` con `{ "errorMessage": "Recurso no encontrado" }`. El catálogo completo está en [docs/operations/errors.md](docs/operations/errors.md).

## Modelos de Datos

### User

-   `username`: `String`, requerido y único (se quitan los espacios de los extremos). El login es por `username`.
-   `email`: `String`, requerido y único; se guarda en minúsculas.
-   `password`: `String`, requerido (se guarda el hash de bcrypt).
-   `role`: `String`, enum (`user`, `admin`), por defecto `user`. El registro siempre crea usuarios `user`.
-   `favoritos`: `[ObjectId]`, referencia al modelo `Calles`.
-   `carsVersion`: `Number`, de uso interno (coordina las operaciones simultáneas del usuario: máximo de coches y borrado de la cuenta); nunca se envía al cliente.
-   `sessionVersion`: `Number`, de uso interno: cambiar la contraseña lo incrementa y así cierra las sesiones anteriores.
-   `timestamps`: `true`.

### Calles

-   `name`: `String`, requerido.
-   `numAparcamientos`: `Number`, requerido, entero mayor o igual que `0`.
-   `ocupadosExternos`: `Number`, opcional, entero mayor o igual que `0`. Plazas ocupadas por coches que no usan la app; lo ajusta el admin con `PATCH /api/calle/:calleId`.
-   `coches`: `[ObjectId]`, referencia al modelo `Cars` (coches aparcados en la calle).
-   `positionMarker`: `[Number]`.
-   `trazado`: `[[Number]]`, opcional. Línea de la calle en el mapa: lista ordenada de 2 a 100 puntos `[latitud, longitud]`, con latitud entre `-90` y `90` y longitud entre `-180` y `180`, como números JSON (no texto). Lo pone el admin con `POST /api/calle` o `PATCH /api/calle/:calleId`; en `PATCH`, si no se envía no cambia, y `null` o `[]` lo borra. Una calle sin trazado no lleva la clave en ninguna respuesta.

`numOcupados` y `numLibres` no se guardan: se calculan al leer la calle y se envían en sus respuestas JSON.

-   `numOcupados` = número de `coches` + `ocupadosExternos`.
-   `numLibres` = `numAparcamientos` − `numOcupados` (nunca menos de `0`).

Si la API recibe `numOcupados` o `numLibres`, los ignora. En calles antiguas sin `ocupadosExternos`, se usa como ajuste el `numOcupados` que tuvieran guardado.

### Eventos

Avisos de los vecinos, inmutables; solo se borran con la cuenta de quien los creó ([ADR 0004](docs/adr/0004-avisos-como-eventos.md), [datos](docs/features/aparcamiento/data.md)).

-   `calle`: `ObjectId`, referencia a `Calles`, requerida.
-   `tipo`: `String`, enum (`aparcado`, `hueco_libre`, `huecos_vistos`, `habia_sitio`, `no_habia_sitio`).
-   `valor`: `String`, enum (`ninguno`, `pocos`, `varios`); obligatorio en `huecos_vistos` y prohibido en los demás.
-   `usuario`: `ObjectId`, referencia a `User` (quien hace la petición).
-   `fuente`: `String`, enum (`vecino`, `gorrilla`, `admin`, `estimacion`, `camara`), por defecto `vecino`.
-   `fecha`: `Date`, por defecto el momento de la petición.
-   Índice `{ calle: 1, fecha: -1 }`.

### Cars

-   `modelo`: `String`, requerido, máximo 50 caracteres.
-   `matricula`: `String`, requerida. Se guarda en mayúsculas sin espacios ni guiones; de 4 a 10 letras y números, con al menos un número; un usuario no repite matrícula.
-   `color`: `String`, máximo 30 caracteres.
-   `owner`: `ObjectId`, referencia al modelo `User` (el usuario que lo crea).
-   `parkVersion`: `Number`, de uso interno (bloqueo de las transacciones al aparcar); nunca se envía al cliente.
-   `timestamps`: `true`.

### Datos no válidos (400)

Al crear o editar una calle o un coche (`POST`/`PATCH` de `/api/calle` y `/api/car`), si los datos no cumplen el modelo la API responde `400` con `{ errorMessage }` y no guarda nada. Al editar, los campos que no se envían no cambian.

| Caso                                                  | `errorMessage`                                                             |
| :---------------------------------------------------- | :------------------------------------------------------------------------- |
| Calle sin `name` (o vacío)                            | `El nombre de la calle es obligatorio`                                     |
| Calle sin `numAparcamientos` (o `null`)               | `El número de aparcamientos es obligatorio`                                |
| `numAparcamientos` negativo, decimal o no numérico    | `El número de aparcamientos debe ser un número entero mayor o igual que 0` |
| Coche sin `modelo` (o vacío)                          | `El modelo es obligatorio`                                                 |
| `modelo` de más de 50 caracteres                      | `El modelo no puede superar los 50 caracteres`                             |
| `color` de más de 30 caracteres                       | `El color no puede superar los 30 caracteres`                              |
| Coche sin `matricula` (o vacía)                       | `La matrícula es obligatoria`                                              |
| `matricula` sin el formato (tras normalizar)          | `La matrícula debe tener de 4 a 10 letras y números, con al menos un número.` |
| `ocupadosExternos` negativo, decimal o no numérico    | `ocupadosExternos debe ser un número entero mayor o igual que 0`           |
| `ocupadosExternos` mayor que `numAparcamientos` (valores resultantes) | `Los ocupados por coches de fuera de la app no pueden superar las plazas totales.` |
| `trazado` que no es una lista de 2 a 100 puntos válidos | `El trazado debe ser una lista de 2 a 100 puntos [latitud, longitud] válidos` |
| Otro campo con un tipo equivocado (p. ej. un objeto en `color`) | `Formato de datos no válido`                                       |
| Aviso con otro `tipo` (`POST /api/calle/:calleId/eventos`) | `El tipo de evento debe ser huecos_vistos, habia_sitio o no_habia_sitio` |
| `huecos_vistos` sin `valor`                           | `Indica cuántos huecos viste: ninguno, pocos o varios`                     |
| `valor` desconocido o que no es texto                 | `El valor debe ser ninguno, pocos o varios`                                |
| `valor` en `habia_sitio` / `no_habia_sitio`           | `Solo los eventos huecos_vistos llevan valor`                              |

Si fallan varios campos a la vez, los mensajes van juntos separados por `. `.

Una matrícula repetida del mismo usuario responde `409` con `{ "errorMessage": "Ya tienes un coche con esa matrícula." }` y no guarda nada. Cada usuario puede tener 10 coches: al crear otro responde `409` con `{ "errorMessage": "Ya tienes 10 coches, el máximo por usuario. Borra uno para añadir otro." }`; quien ya tenía más los conserva.

### Respuesta del mapa público (`GET /api/calle/publico`)

```json
[
  {
    "_id": "…",
    "name": "Feria",
    "positionMarker": [37.4, -5.98],
    "disponibilidad": { "nivel": "1", "tipo": "hueco_avisado", "minutos": 4 },
    "historico": { "categoria": "a_veces", "llegadas": 3 },
    "trazado": [[37.4, -5.98], [37.401, -5.981]]
  }
]
```

`disponibilidad` es una de `{nivel:"1", tipo:"hueco_avisado", minutos}`, `{nivel:"1b", tipo:"huecos_vistos", valor, minutos}`, `{nivel:"2", tipo:"historico", categoria, llegadas}` o `{nivel:"3", tipo:"sin_datos"}`; `historico` es `{categoria, llegadas}` o `null`. `trazado` solo está en las calles que lo tienen. Reglas y límites por usuario: [disponibilidad.md](docs/features/calles/disponibilidad.md). Qué datos son públicos: [clasificación de datos](docs/security/data-classification.md).

En el registro (`POST /api/auth/signup`), un `username` o `email` ya usado responde `409` con `El nombre de usuario o el email ya están en uso.`, también si llegan dos registros iguales a la vez. Longitudes máximas: `username` 30 caracteres, `email` 254 y `password` 72 bytes en UTF-8 (`400`). Se admiten 10 registros por IP y hora (creados o `409`); después, `429` ([detalles](docs/operations/config.md#límite-de-registros)).

## Middlewares

-   `isAuthenticated`: Valida el JWT y consulta la cuenta en cada petición protegida. Si ya no existe o cambió su contraseña después de emitirse el token, devuelve `401` con `{ "errorMessage": "Token no valido o no hay token" }`, aunque el JWT siga vigente.
-   `isAdmin`: Comprueba el rol vigente de la cuenta. Si se retira el rol `admin`, en la siguiente petición las rutas de solo admin devuelven `403` con `{ "errorMessage": "No eres Admin" }` sin esperar a que caduque el JWT. Las rutas públicas no usan estos middlewares.
## Mantenimiento

### Demo de la Macarena

Usa una base nueva y exclusiva para la demo, nunca la del barrio. Con la réplica local en marcha, ejecuta desde el directorio del servidor:

```bash
export MONGODB_URI='mongodb://127.0.0.1:27017/macarena-demo?directConnection=true'
npm run seed:demo
npm run dev
```

El script requiere que el nombre de la base termine en `-demo`; si no, sale con código 1 antes de conectar. No lee `env/.env`. La API debe usar la misma URI de demo en esa terminal.

Comprueba `GET /api/calle/publico`: verás Feria, Relator, San Luis, Parras, Castellar y Bustos Tavera con capacidades ficticias (no públicas). Los avisos sintéticos de Feria y Relator caducan en el mapa a los 15 minutos. No se crean cuentas. Ejecuta el script una sola vez por base: añade datos sin borrar los anteriores y repetirlo duplica las calles.

Las seis llevan también su [trazado real](#trazados-de-la-demo).

### Simulador de la Macarena y Utrera

Para repetir escenarios y comprobar los cálculos de disponibilidad, `simulate:demo` crea en una base `-demo` **vacía** seis calles (por defecto, las de la Macarena) con 40 vecinos ficticios (`vecino01` … `vecino40`, correos `@demo.invalid`), un coche por vecino y unas 8 semanas de llegadas sintéticas:

```bash
export MONGODB_URI='mongodb://127.0.0.1:27017/macarena-sim-demo?directConnection=true'
npm run simulate:demo -- --semilla 42
npm run dev
```

Para probar el mapa alrededor de la calle Molares en Utrera sin modificar la demo de la Macarena, usa otra base vacía:

```bash
export MONGODB_URI='mongodb://127.0.0.1:27017/utrera-sim-demo?directConnection=true'
npm run simulate:demo -- --zona utrera --semilla 42
npm run dev
```

Con `--zona utrera`, los seis perfiles descritos abajo se aplican, en orden, a Molares, La Palma, Juan Domínguez, Coronil, San Juan Bosco y Daoiz. El simulador usa marcadores fijos de calles públicas, no la ubicación del teléfono. Las plazas y los avisos son ficticios. Fuente de los marcadores: [OpenAlfa](https://spain-streets.openalfa.com/streets/calle-molares-41710-utrera-province-of-sevilla), © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL).

- `--semilla <entero>` (0 a 4294967295, por defecto 1) y `--ahora <fecha ISO con zona>` (por defecto, el momento actual; por ejemplo `2026-12-15T09:40:00Z`). En la misma zona, la misma semilla y el mismo `--ahora` crean exactamente los mismos datos, identificadores incluidos. La primera línea de la salida indica el `--ahora` usado para poder repetirlo.
- Estado de la Macarena en `--ahora`: Feria con un hueco avisado hace 4 min (nivel 1), Relator con huecos vistos «varios» hace 6 min (nivel 1b), San Luis «normalmente hay sitio», Parras «difícil» y Castellar «a veces» (nivel 2, histórico) y Bustos Tavera sin datos (nivel 3). Hay 21 coches aparcados (7, 4, 5, 2, 3 y 0), coherentes entre la calle, el coche (`aparcadoDesde`) y su evento `aparcado`.
- La salida resume por calle el nivel que calcula `services/disponibilidad.js`, el mismo que devolverá `GET /api/calle/publico` si la API arranca a la vez. Con un `--ahora` antiguo, los avisos de 15 min ya habrán caducado en la API.
- Todos los vecinos usan la contraseña ficticia `Demo1234`, solo para bases de demo locales.
- `--sin-acceso` crea los mismos datos, pero cada ejecución da a los vecinos una contraseña aleatoria que no se guarda ni se muestra: la segunda línea de la salida dice «Vecinos ficticios sin acceso: su contraseña es aleatoria y no se muestra.». Úsala para una demo publicada en internet, donde nadie debe poder entrar como un vecino ficticio.
- Igual que `seed:demo`, exige que la base termine en `-demo` y no lee `env/.env`. Si la base ya tiene usuarios, coches, calles o eventos, sale con código 1 sin escribir nada: «La base demo ya tiene datos. Usa una base -demo vacía para no mezclar escenarios.». Unos argumentos inválidos muestran el uso y salen con código 1.

#### Trazados de la demo

Los trazados (`trazado`) de las doce calles de la demo, seis de la Macarena y seis de Utrera, son tramos reales, guardados en `scripts/lib/trazados-demo.js`: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL, consultados el 2026-12-23. Los scripts no llaman a la red. Los marcadores de Relator, San Luis, Parras, Castellar y Bustos Tavera salen de los mismos datos. Una base `-demo` creada antes no recibe ni los trazados ni esos marcadores: hay que volver a crearla en otra base vacía.

### Simulador dinámico de aparcamientos

`simulate:dinamico` añade, sobre un escenario ya creado por `simulate:demo`, aparcamientos y salidas sucesivos de los vecinos ficticios, para ver cómo cambian el mapa y la disponibilidad con la API arrancada. **Necesita ejecutar antes `simulate:demo`** en la misma base y con la misma zona:

```bash
export MONGODB_URI='mongodb://127.0.0.1:27017/macarena-sim-demo?directConnection=true'
npm run simulate:demo -- --semilla 42
npm run simulate:dinamico -- --pasos 30 --cada 10
```

Uso: `npm run simulate:dinamico -- [--zona utrera] [--semilla <entero>] [--pasos <entero>] [--cada <segundos>]`.

- Por defecto: la Macarena, semilla 1, 20 pasos y 5 segundos entre pasos. `--zona utrera` usa el escenario de Utrera; `--semilla` va de 0 a 4294967295, `--pasos` de 1 a 10000 y `--cada` de 0 a 3600 (0 = sin espera). Unos argumentos inválidos o desconocidos muestran el uso y salen con código 1 sin escribir nada.
- Cada paso es una acción elegida con la semilla a partir del estado actual de la base: un coche sin aparcar de un vecino `@demo.invalid` aparca en una calle de la zona (nunca en una con tantos coches de la app como `numAparcamientos`) o un coche aparcado sale y deja un hueco libre. Se escribe en una transacción igual que lo hace la API: la calle (`coches`), el coche (`aparcadoDesde`) y un evento `aparcado` o `hueco_libre` del dueño con la fecha real del paso, así que el mapa de la API lo refleja al momento. Un coche no está nunca en dos calles.
- Un coche que acaba de actuar no se elige otra vez en los 10 minutos siguientes mientras haya otro candidato.
- La misma zona, semilla y estado inicial de la base dan la misma secuencia de acciones; solo cambian las fechas.
- Escribe una línea por paso (`Paso 1: vecino07 sale de Feria (hueco libre).`, `Paso 2: vecino12 aparca en Parras.`) y al final `Simulación dinámica terminada: <N> pasos (<a> aparcamientos y <s> salidas).`. Ctrl+C (SIGINT) o SIGTERM paran entre pasos, sin dejar ninguno a medias, imprimen la línea final y salen con código 0.
- Igual que `simulate:demo`, exige que la base termine en `-demo` y no lee `env/.env`. Si la base no tiene el escenario del simulador para esa zona (sus seis calles y coches de vecinos `@demo.invalid`), sale con código 1 sin escribir nada: «La base demo no tiene un escenario del simulador para esta zona. Ejecuta antes npm run simulate:demo.».
- Úsalo solo en una base `-demo` propia y local: no lo lances contra una demo compartida o que otra persona esté usando, porque escribe aparcamientos y avisos que verán en su mapa. No usa GPS ni WebSockets.

#### Ver el mapa en tiempo real

Con la API arrancada sobre la **misma** base `-demo` (misma `MONGODB_URI`) y el mapa público abierto, los marcadores cambian solos mientras `simulate:dinamico` escribe, sin recargar el navegador: la API detecta los cambios con un change stream de MongoDB (también los de procesos externos) y avisa al mapa por `GET /api/calle/publico/cambios` ([ADR 0005](docs/adr/0005-change-stream-y-sse-para-el-mapa.md)).

```bash
# terminal 1
export MONGODB_URI='mongodb://127.0.0.1:27017/macarena-sim-demo?directConnection=true'
npm run simulate:demo -- --semilla 42
# Clave temporal de 32 bytes aleatorios; cada reinicio invalida las sesiones.
TOKEN_SECRET="$(node -p 'require("node:crypto").randomBytes(32).toString("hex")')" node server.js

# terminal 2 (misma base)
export MONGODB_URI='mongodb://127.0.0.1:27017/macarena-sim-demo?directConnection=true'
npm run simulate:dinamico -- --pasos 30 --cada 10
```

`node server.js` no lee `env/.env`: así la API usa la base de demo de esa terminal. Ctrl+C (SIGINT) o SIGTERM cierran las conexiones de tiempo real y salen con código 0.

### Limpiar coches fantasma

Antes, borrar un coche (`DELETE /api/car/:carId`) no lo sacaba de las calles donde estaba aparcado, así que su plaza quedaba ocupada para siempre. Ahora se saca al borrarlo; este script limpia los que quedaron de antes. Usa `MONGODB_URI` de `env/.env` o, si no existe, el MongoDB local de Docker. Requiere Node 22.9 o superior (`--env-file-if-exists`).

-   `npm run clean:phantom-cars`: solo muestra qué calles tienen coches que ya no existen. No cambia nada.
-   `npm run clean:phantom-cars -- --apply`: quita esos coches de las calles.

Se puede ejecutar varias veces: si no queda nada que limpiar, no cambia nada.

### Usuarios duplicados

El servidor solo empieza a aceptar peticiones cuando la base de datos está conectada y tiene sus índices, entre ellos el índice único de `username` y el de `email`. Si una base de datos antigua tiene dos usuarios con el mismo `username` (antes no era único), MongoDB no puede crear el índice: el servidor termina con código 1 y el mensaje `No se puede crear el índice único: hay usuarios duplicados`. No borra ni cambia nada.

Para ver los duplicados (en `mongosh`, sobre la base de datos de la API):

```js
db.users.aggregate([
  { $group: { _id: "$username", ids: { $push: "$_id" }, emails: { $push: "$email" }, n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } }
])
```

Cambia el `username` de todas las cuentas repetidas menos una (por ejemplo `db.users.updateOne({ _id: ObjectId("...") }, { $set: { username: "maria2" } })`) y avisa a esas personas de su nuevo nombre de usuario. Así no se borra ninguna cuenta ni cambian sus ids (coches y favoritos siguen enlazados). Después, arranca el servidor de nuevo.

## Tests

Tests de integración de la API con **Vitest** y **Supertest**. Cada archivo de tests levanta un MongoDB temporal en memoria (`mongodb-memory-server`) como réplica de un nodo, para que funcionen las transacciones, así que no hace falta Docker ni se tocan los datos reales. La primera ejecución descarga el binario de MongoDB.

-   `npm test`: Vitest en modo watch.
-   `npm run test:run`: ejecuta la suite una vez. Vitest procesa los archivos de uno en uno para que las réplicas de MongoDB y los cálculos de bcrypt no compitan por CPU. Las peticiones simultáneas dentro de cada prueba siguen siendo concurrentes.

Los tests están en `tests/` y fijan el comportamiento actual de la API. Los casos marcados como `Current behavior (pinned)` documentan comportamientos que probablemente sean bugs y se corregirán aparte.
