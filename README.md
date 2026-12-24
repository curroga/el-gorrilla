# El Gorrilla

**Tu gorrilla digital:** mira dónde hay sitio en tu barrio antes de dar vueltas, y ayuda
a tus vecinos avisando cuando dejas tu plaza. La portada es el mapa público, con
cada calle pintada según lo fácil que es encontrar sitio: no hace falta una cuenta para consultar las calles; sí para registrar
coches y aparcar. Más detalle en la [propuesta de producto](client/docs/producto/propuesta.md).

## Estructura del repositorio

| Carpeta              | Qué contiene                                                                 |
| -------------------- | ---------------------------------------------------------------------------- |
| [`client/`](client/) | Frontend: React 18 + Vite, React Router 6, Leaflet y Axios. Pruebas con Vitest. |
| [`server/`](server/) | API: Node.js, Express y MongoDB con Mongoose; autenticación con JWT. Pruebas con Vitest. |

Cada app es un proyecto npm independiente, con su propio `package.json` y `package-lock.json`.

## Puesta en marcha

Cliente (detalle en [client/README.md](client/README.md)):

```bash
cd client
npm install
npm run dev
```

Servidor (detalle en [server/Readme.md](server/Readme.md), incluida la réplica local de MongoDB):

```bash
cd server
npm install
npm run dev
```

Pruebas de cada app, desde su carpeta: `npm run test:run`.

## Documentación

- [client/docs](client/docs/README.md): documentación del cliente.
- [server/docs](server/docs/README.md): documentación del servidor (arquitectura, ADR, seguridad, operaciones).
- [design/system.md](design/system.md): sistema de diseño actual; las propuestas del mapa están en `design/mapa-principal/` y la elegida es la 04.
- [client/design](client/design/): el diseño anterior, solo como referencia.

## Integración continua

Los dos workflows usan Node.js 26.15.1 y se ejecutan cuando cambia la [`.nvmrc`](.nvmrc) de la raíz, su propio archivo o los archivos de la aplicación correspondiente:

- [`.github/workflows/client.yml`](.github/workflows/client.yml): `npm ci`, `npm run test:run` y `npm run build` en `client/`.
- [`.github/workflows/server.yml`](.github/workflows/server.yml): `npm ci` y `npm run test:run` en `server/` (MongoDB en memoria).

## Despliegue

- **Cliente:** Netlify, con directorio base `client` (configuración en [client/netlify.toml](client/netlify.toml)).
- **Servidor:** todavía no está desplegado. Imagen Docker, variables y plan de despliegue en [server/docs/architecture/deployment.md](server/docs/architecture/deployment.md).

## Historia

Este repositorio une `curroga/el-gorrilla-client` y `curroga/el-gorrilla-server`,
conservando la historia de commits de ambos en `client/` y `server/`.
