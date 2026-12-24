# El Gorrilla — Client

Cliente de El Gorrilla para consultar calles, registrar coches y aparcar. La portada
`/` es el mapa público de calles, cada una pintada según lo fácil que es encontrar
sitio. No hace falta una cuenta para consultar las
calles; sí para registrar un aparcamiento. La ruta privada `/calles` sigue disponible.

Usa **React 18 + Vite**, React Router 7, CSS con temas claro y oscuro, Leaflet
(`react-leaflet`) y Axios. Pruebas con **Vitest** y Testing Library.

## Requirements

- Node.js 26.15.1 (same version CI and Netlify use)
- The API from [`server/`](../server/) in this repo (`curroga/el-gorrilla`) running locally or deployed

## Setup

```bash
npm install
```

The API base URL comes from `VITE_SERVER_URL`. When unset it defaults to
`http://localhost:5005/api`, the server's default port, so a local server
works without any setting. To point elsewhere, create a `.env` file:

```bash
VITE_SERVER_URL=https://your-api.example.com/api
```

`VITE_ZONA` (optional, build time) names the place the app covers, for example
`Utrera`. Without it the copy names no place. See [configuración](docs/operations/config.md).

## Scripts

| Command            | What it does                                        |
| ------------------ | --------------------------------------------------- |
| `npm run dev`      | Dev server on http://localhost:3000 (alias: `start`) |
| `npm run build`    | Production build into `build/`                      |
| `npm run preview`  | Serve the production build locally                  |
| `npm test`         | Vitest in watch mode                                |
| `npm run test:run` | Run the test suite once                             |
| `npm run coverage` | Run the tests with a coverage report                |

## Project structure

```
src/
├── components/   shell/, mapa-publico/ (portada), maps/ (gestión), cars/, calles/, Login, IsPrivate
├── pages/        Pantallas: Mapa, Signup, Profile, calles/, errores/
├── context/      Sesión y tema
├── services/     Axios clients for the API (auth, calles, cars)
└── test/         Vitest setup, mocks and render helpers
```

La barra inferior —la superior a partir de 48rem de ancho— enlaza a **Mapa**, **Mis coches** (`/cars`) y **Perfil** (`/profile`).
Sin sesión, las rutas privadas llevan a `/login`. Al entrar o crear una cuenta
(`/signup`) se recupera el destino solicitado o, por defecto, `/`.

En **Perfil › Apariencia** (`/profile/apariencia`) puedes elegir **Automático**,
**Claro** u **Oscuro**. Sin cuenta, usa **Menú › Tema**. La elección se guarda
solo en este dispositivo.

En **Perfil › Tu cuenta** puedes cambiar la contraseña o borrar la cuenta.

[Componentes y rutas](docs/architecture/components.md) · [Mapa público](docs/features/mapa/flujo.md) · [Sesión y retorno](docs/features/sesion/flows.md) · [Perfil](docs/features/perfil/README.md) · [Mis coches](docs/features/coches/README.md) · [Temas](docs/architecture/estilos-y-temas.md)

## Instalar en el móvil

- **iPhone (Safari):** toca **Compartir › Añadir a pantalla de inicio**.
- **Android (Chrome):** abre el menú y toca **Instalar aplicación** o
  **Añadir a pantalla de inicio**, según la versión.

El icono abre el mapa en una ventana independiente del navegador. La aplicación
necesita conexión; no incluye un modo sin conexión.

## Deployment

Deployed on Netlify (`netlify.toml`): runs `npm run build`, publishes `build/`,
and redirects every path to `index.html` so client-side routing works. It also sets the
[security headers](docs/architecture/deployment.md#cabeceras-de-seguridad); changing the
inline theme script in `index.html` means updating its hash there.
