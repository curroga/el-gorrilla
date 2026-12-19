---
title: Cliente — tratamiento de errores en la UI
owner: curroga
sources:
  - src/components/**
  - src/pages/**
  - src/context/auth.context.js
  - src/utils/carValidation.js
verified: 580de48
status: current
---

# Tratamiento de errores en la UI

El cliente no define códigos de error propios: reacciona al estado HTTP y al campo `errorMessage` que devuelve la API. Los códigos y mensajes del servidor están en el [Readme del servidor, «Datos no válidos (400)»](https://github.com/curroga/el-gorrilla-server/blob/master/Readme.md#datos-no-válidos-400) y en su [catálogo de errores](https://github.com/curroga/el-gorrilla-server/blob/master/docs/operations/errors.md). Esta tabla dice qué ve el usuario en cada pantalla.

| Acción | Error | Qué ve el usuario | ¿Reintentable desde la UI? | Código |
|---|---|---|---|---|
| Arranque / validar sesión | cualquiera en `GET /auth/verify` | Nada: queda como no autenticado (`isLoggedIn = false`) | sí, iniciando sesión | `src/context/auth.context.js:authenticaUser` |
| Login | 400 o 401 | `errorMessage` del servidor bajo el formulario | sí | `src/components/Login.jsx:handleLogin` |
| Login | otro estado o error de red | navega a `/error` (página que solo muestra «Error») | no | `src/components/Login.jsx:handleLogin` |
| Registro | 400 | `errorMessage` del servidor bajo el formulario | sí | `src/pages/Signup.jsx:handleSignup` |
| Registro | otro estado (incluido 409 de usuario o email repetido) o error de red | navega a `/error` | no | `src/pages/Signup.jsx:handleSignup` |
| Lista de calles | cualquiera | el spinner no desaparece (solo `console.log`) | recargando la página | `src/pages/calles/CallesList.jsx:getData` |
| Detalle de calle | cualquiera al cargar | navega a `/error` | no | `src/pages/calles/CallesDetails.jsx:getData` |
| Comprobar favorito | cualquiera | `errorMessage` del servidor o «No se pudo comprobar si la calle está en favoritos.»; el botón de favorito no aparece | recargando | `src/pages/calles/CallesDetails.jsx:getFavoriteState` |
| Añadir / quitar favorito | cualquiera | `errorMessage` del servidor o «No se pudo actualizar favoritos. Inténtalo de nuevo.»; el estado del botón no cambia | sí | `src/pages/calles/CallesDetails.jsx:handleToggleFavorite` |
| Borrar calle (admin) | cualquiera | navega a `/error` | no | `src/pages/calles/CallesDetails.jsx:handleDelete` |
| Editar calle (admin) | cualquiera al cargar o guardar (incluido 400) | navega a `/error` | no | `src/pages/calles/CallesEdit.jsx:getData`, `handleUpdate` |
| Crear calle (admin) | validación local: nombre vacío o plazas `<= 0` | `alert('Por favor, completa ...')` | sí | `src/components/calles/AddCalles.jsx:nextStep`, `handleSubmit` |
| Crear calle (admin) | cualquiera de la API | `alert('Error al crear la calle. Inténtalo nuevamente.')` | sí | `src/components/calles/AddCalles.jsx:handleSubmit` |
| Aparcar / retirar coche | cualquiera | navega a `/error` | no | `src/components/cars/CarListNombre.jsx:handleAparcar`, `handleQuitar` |
| Cargar mis coches en el detalle de calle | cualquiera | navega a `/error` | no | `src/components/cars/CarListNombre.jsx:getData` |
| Lista de coches | cualquiera al cargar | el spinner no desaparece | recargando | `src/components/cars/CarList.jsx:getData` |
| Crear coche | validación local: `modelo` o `matricula` vacíos | «El modelo es obligatorio» / «La matrícula es obligatoria» | sí | `src/utils/carValidation.js:carFormError` |
| Crear coche | cualquiera de la API | `errorMessage` del servidor o «No se pudo agregar el vehículo» | sí | `src/components/cars/AddCars.jsx:handleSubmit` |
| Editar / borrar coche | cualquiera | navega a `/error` | no | `src/components/cars/CarList.jsx:handleUpdate`, `handleDelete` |
| Calles favoritas en el perfil | cualquiera | el spinner no desaparece | recargando | `src/components/calles/ListaFavoritos.jsx:getData` |
| Contadores del perfil | cualquiera | contadores a 0 (solo `console.log`) | recargando | `src/pages/Profile.jsx:fetchStats` |

`src/utils/carValidation.js` repite en el cliente las comprobaciones del servidor para `modelo` y `matricula` (según su comentario).

## Hallazgos

- Varias pantallas no salen del spinner cuando la petición falla porque el `catch` no cambia `isFetching` (`CallesList.getData`, `CarList.getData`, `ListaFavoritos.getData`).
- Un token caducado o inválido no se trata: el interceptor de `config.service.js` solo añade la cabecera, no reacciona a 401, y `AuthContext` solo revalida al arrancar, al hacer login y al hacer logout.

  > Inferred: con un token caducado en mitad de la sesión, las pantallas acaban en `/error` o en el spinner, no en el login.

- `Signup` trata el 409 (usuario o email repetido) como error genérico y navega a `/error`, aunque el servidor envía un `errorMessage` legible.
- `/error` muestra «Algo ha salido mal» y las rutas desconocidas, «Página no encontrada». Ambas ofrecen «Volver al mapa» (`/`) y respetan el tema elegido.
