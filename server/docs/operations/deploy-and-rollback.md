---
title: Despliegue y vuelta atrás
owner: curroga
sources:
  - ../.github/workflows/server.yml
  - Dockerfile
  - package.json
  - server.js
  - db/index.js
  - routes/index.routes.js
  - scripts/simulate-demo.js
  - scripts/lib/trazados-demo.js
verified: pendiente (rama feat/predespliegue-api)
status: current
---

# Despliegue y vuelta atrás

**La API no está desplegada.** Esta página es el procedimiento previsto, válido para cualquier hosting de contenedores; el hosting está sin decidir (Fly.io, Render Starter o Render Free) y no hay workflow de despliegue: `.github/workflows/server.yml`, en la raíz del repositorio, solo ejecuta los tests. Topología, variables y requisitos del tiempo real: [deployment.md](../architecture/deployment.md).

## Antes de desplegar

- [ ] Hosting elegido, con una sola instancia siempre encendida y proxy HTTPS que no corte conexiones inactivas antes de 25 s ni acumule las respuestas SSE ([deployment.md](../architecture/deployment.md#tiempo-real-sse-una-sola-instancia-siempre-encendida)).
- [ ] Clúster de MongoDB Atlas creado y un usuario de base de datos solo para la API.
- [ ] Lista de IP de Atlas decidida: la IP de tu máquina para cargar la demo y, para la API, la IP de salida del hosting o `0.0.0.0/0`.
- [ ] `TOKEN_SECRET` nuevo y aleatorio, distinto del de local, guardado solo en el hosting.
- [ ] URL del sitio de Netlify conocida (para `ORIGIN`).
- [ ] Tests en verde en la rama que se despliega (`npm run test:run`).

## Desplegar

1. **Atlas.** Crea el clúster y el usuario de la API. Copia la URI `mongodb+srv://…` y añádele el nombre de la base de la demo, por ejemplo `utrera-demo`.
2. **Cargar la demo, una sola vez, desde una máquina de confianza.** Desde `server/`, con tu IP en la lista de Atlas:

   ```bash
   MONGODB_URI='<uri-de-atlas>/utrera-demo' npm run simulate:demo -- --zona utrera --sin-acceso
   ```

   El nombre de la base tiene que terminar en `-demo` y la base tiene que estar vacía; si no, el script sale con código 1 sin escribir nada. `--sin-acceso` da a los vecinos ficticios una contraseña aleatoria que no se muestra: nadie puede entrar como ellos. No pongas la URI en un archivo del repositorio ni en el historial compartido. Las seis calles de Utrera llevan su trazado real: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL, consultado el 2026-12-23 ([trazados de la demo](../../Readme.md#trazados-de-la-demo)).
3. **Imagen.** El hosting construye `server/Dockerfile` (contexto `server/`). Para probarla antes en local:

   ```bash
   docker build -t el-gorrilla-api server/
   docker run --rm -p 5005:5005 -e TOKEN_SECRET=<secreto> -e MONGODB_URI='<uri>' -e ORIGIN=http://localhost:3000 el-gorrilla-api
   ```

4. **Variables en el hosting:** `TOKEN_SECRET` y `MONGODB_URI` como secretos, `ORIGIN` con el origen u orígenes de Netlify separados por comas, `TRUST_PROXY=1` y `PORT` solo si el hosting lo exige. Chequeo de salud: `GET /api/salud`. Una instancia, sin escalado automático.
5. **Desplegar y verificar la API** (sección siguiente).
6. **Cliente.** En Netlify, define `VITE_SERVER_URL=https://<api>/api` (con `/api` al final) en las variables de build y vuelve a desplegar el sitio: Vite la inserta al construir, así que sin un build nuevo el cliente sigue llamando a `http://localhost:5005/api` ([configuración del cliente](../../../client/docs/operations/config.md)).
7. Abre el sitio de Netlify: el mapa de Utrera carga y, sin errores de CORS en la consola, recibe los avisos en directo.

## Verificar

- `GET https://<api>/api/salud` responde `200` `{"estado":"ok","mongo":"conectado"}`; con MongoDB caído, `503` `{"estado":"error","mongo":"desconectado"}` (`routes/index.routes.js`).
- `GET https://<api>/api/` responde `"All good in here"`.
- `GET https://<api>/api/calle/publico` devuelve las seis calles de Utrera.
- El proceso solo escucha cuando la base de datos está conectada y con índices; si no, sale con código 1 (`server.js`, `db/index.js`) y el hosting lo reinicia. En los logs del arranque aparece `Connected to Mongo! Database name: "utrera-demo"`.
- Paneles y alertas: TBD (owner: curroga).

## Volver atrás

1. **API:** vuelve a desplegar la imagen o el commit anterior con el mecanismo del hosting (Fly.io y Render guardan las versiones previas). Las variables no cambian.
2. **Cliente:** si el problema es la API, Netlify permite publicar de nuevo un despliegue anterior; quitar `VITE_SERVER_URL` y reconstruir deja el sitio sin API (llama a `http://localhost:5005/api`).
3. **Base de datos:** no hay migraciones en el repositorio. Los cambios de esquema conocidos se hicieron compatibles con los datos antiguos sin migrarlos (calles con `numOcupados` guardado, [ADR 0002](../adr/0002-ocupacion-calculada-al-leer.md)); el índice único de `username` exige limpiar duplicados antes de arrancar ([runbook](runbooks/usuarios-duplicados.md)). Para rehacer la demo, carga el simulador en otra base `-demo` vacía y cambia `MONGODB_URI`.
4. **Secretos:** si `TOKEN_SECRET` se filtra, cámbialo en el hosting y reinicia: invalida todas las sesiones.

## Open questions

- ¿Qué hosting y qué herramienta de despliegue (integración con GitHub, CLI del hosting)? (owner: curroga)
- ~~¿Hace falta un endpoint de salud que compruebe MongoDB?~~ Resuelto: `GET /api/salud`.
- ~~¿Cómo se volverá a la versión anterior?~~ Resuelto en general: imagen o commit anterior desde el hosting; el detalle depende del hosting elegido.
