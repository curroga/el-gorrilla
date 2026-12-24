---
title: Cliente — tratamiento de errores en la UI
owner: curroga
sources:
  - src/components/**
  - src/pages/**
  - src/context/auth.context.js
  - src/hooks/useCargaLista.js
  - src/utils/carValidation.js
verified: 580de48
status: current
---

# Tratamiento de errores en la UI

El cliente no define códigos de error propios: reacciona al estado HTTP y al campo `errorMessage` que devuelve la API. Los códigos y mensajes del servidor están en el [Readme del servidor, «Datos no válidos (400)»](../../../server/Readme.md#datos-no-válidos-400) y en su [catálogo de errores](../../../server/docs/operations/errors.md). Esta tabla dice qué ve el usuario en cada pantalla.

| Acción | Error | Qué ve el usuario | ¿Reintentable desde la UI? | Código |
|---|---|---|---|---|
| Arranque / validar sesión | cualquiera en `GET /auth/verify` | Nada: queda como no autenticado (`isLoggedIn = false`) | sí, iniciando sesión | `src/context/auth.context.js:authenticaUser` |
| Login | 400 o 401 | `errorMessage` del servidor bajo el formulario | sí | `src/components/Login.jsx:handleLogin` |
| Login | otro estado o error de red | navega a `/error` (página que solo muestra «Error») | no | `src/components/Login.jsx:handleLogin` |
| Registro | 400 | `errorMessage` del servidor bajo el formulario | sí | `src/pages/Signup.jsx:handleSignup` |
| Registro | otro estado (incluido 409 de usuario o email repetido) o error de red | navega a `/error` | no | `src/pages/Signup.jsx:handleSignup` |
| Mapa, primera lectura | fallo de red u otro error | «No se han podido cargar las calles.» en la hoja o el panel | «Reintentar» | `src/pages/Mapa.jsx`, `src/components/mapa-publico/useLectura.js` |
| Mapa, con calles ya leídas | falla la lectura en segundo plano o se pierde el canal en vivo | «Sin conexión · datos de hace 14 min»; las calles siguen, los avisos envejecen y a los 15 min dejan de contar ([detalle](../features/mapa/flujo.md#sin-conexión)) | «Reintentar», y solo al volver la conexión | `src/components/mapa-publico/Flota.jsx:SinConexion` |
| Mapa, `?calle=` de una calle que no está | — | «Esta calle ya no está disponible.» y la lista | — | `src/pages/Mapa.jsx` |
| «Mi ubicación» | permiso denegado | «No tenemos permiso para ver dónde estás. Puedes darlo en los ajustes del navegador.» | sí | `src/hooks/useUbicacion.js` |
| «Mi ubicación» | sin señal, sin tiempo (10 s) o sin soporte | «No hemos podido saber dónde estás. Prueba otra vez en un momento.» | sí | `src/hooks/useUbicacion.js` |
| Aparcar desde la ficha | 429 / otro error | `errorMessage` del servidor / «No se ha podido confirmar el aparcamiento.»; conserva el coche elegido | sí | `src/components/mapa-publico/SelectorCoche.jsx` |
| «Me voy» desde el mapa | 429 / otro error | `errorMessage` del servidor / «No se ha podido avisar de que te vas.» | sí | `src/components/mapa-publico/AvisosAparcados.jsx` |
| Lista de calles | fallo de red u otro estado distinto de 401 | «No se han podido cargar las calles.» | «Reintentar» | `src/pages/calles/CallesList.jsx` |
| Detalle de calle | cualquiera al cargar | navega a `/error` | no | `src/pages/calles/CallesDetails.jsx:getData` |
| Comprobar favorito | cualquiera | `errorMessage` del servidor o «No se pudo comprobar si la calle está en favoritos.»; el botón de favorito no aparece | recargando | `src/pages/calles/CallesDetails.jsx:getFavoriteState` |
| Añadir / quitar favorito | 404 (la calle ya no existe) | «No se pudo actualizar favoritos. Inténtalo de nuevo.» (no muestra el `errorMessage` «Calle no encontrada»); el estado del botón no cambia | sí | `src/pages/calles/CallesDetails.jsx:handleToggleFavorite` |
| Añadir / quitar favorito | otro error | `errorMessage` del servidor o «No se pudo actualizar favoritos. Inténtalo de nuevo.»; el estado del botón no cambia | sí | `src/pages/calles/CallesDetails.jsx:handleToggleFavorite` |
| Borrar calle (admin) | cualquiera | navega a `/error` | no | `src/pages/calles/CallesDetails.jsx:handleDelete` |
| Editar calle | abrir `/calles/:calleId/edit` sin ser admin | vuelve al detalle de la calle sin pedir datos | — | `src/pages/calles/CallesEdit.jsx` |
| Editar calle (admin) | cualquiera al cargar | navega a `/error` | no | `src/pages/calles/CallesEdit.jsx:getData` |
| Editar calle (admin) | 400 al guardar | `errorMessage` del servidor en el formulario o «No se pudo guardar la calle. Revisa los datos.»; conserva lo escrito | sí | `src/pages/calles/CallesEdit.jsx:handleUpdate` |
| Editar calle (admin) | 403 al guardar | vuelve al detalle de la calle | no | `src/pages/calles/CallesEdit.jsx:handleUpdate` |
| Editar calle (admin) | otro error al guardar | navega a `/error` | no | `src/pages/calles/CallesEdit.jsx:handleUpdate` |
| Crear calle (admin) | validación local: nombre vacío o plazas `<= 0` | «Por favor, completa los datos básicos antes de continuar» en el formulario | sí | `src/components/calles/AddCalles.jsx:handleSubmit` |
| Crear o editar calle (admin) | trazado de un solo punto | «No se ha guardado: el trazado tiene un solo punto.», sin llamar a la API | sí | `src/components/maps/trazado.js` |
| Crear calle (admin) | 400 de la API con `errorMessage` | el `errorMessage` en el formulario (p. ej. «Los ocupados por coches de fuera de la app no pueden superar las plazas totales.») | sí | `src/components/calles/AddCalles.jsx:handleSubmit` |
| Crear calle (admin) | otro error de la API | «Error al crear la calle. Inténtalo nuevamente.» en el formulario | sí | `src/components/calles/AddCalles.jsx:handleSubmit` |
| Aparcar / retirar coche | cualquiera | navega a `/error` | no | `src/components/cars/CarListNombre.jsx:handleAparcar`, `handleQuitar` |
| Cargar mis coches en el detalle de calle | cualquiera | navega a `/error` | no | `src/components/cars/CarListNombre.jsx:getData` |
| Lista de coches | fallo de red u otro estado distinto de 401 | «No se han podido cargar tus vehículos.» | «Reintentar» | `src/components/cars/CarList.jsx` |
| Crear coche | validación local: `modelo` o `matricula` vacíos | «El modelo es obligatorio» / «La matrícula es obligatoria» | sí | `src/utils/carValidation.js:carFormError` |
| Crear coche | cualquiera de la API | `errorMessage` del servidor o «No se pudo agregar el vehículo» | sí | `src/components/cars/AddCars.jsx:handleSubmit` |
| Editar coche | 400 o 409 con `errorMessage` (p. ej. «La matrícula debe tener de 4 a 10 letras y números, con al menos un número.», «Ya tienes un coche con esa matrícula.») | el `errorMessage` en el formulario de edición | sí | `src/components/cars/CarList.jsx:handleUpdate`, `src/components/cars/InfoCard.jsx` |
| Editar coche | otro error (incluido 404 `{ errorMessage: "Coche no encontrado" }`) | navega a `/error` | no | `src/components/cars/CarList.jsx:handleUpdate` |
| Borrar coche (tras confirmarlo) | cualquiera | navega a `/error` | no | `src/components/cars/CarList.jsx:handleDelete` |
| Calles favoritas en el perfil | fallo de red u otro estado distinto de 401 | «No se han podido cargar tus calles favoritas.» | «Reintentar» | `src/components/calles/ListaFavoritos.jsx` |
| Carga de cualquiera de estas tres listas | 401 de la sesión vigente | cierra sesión y abre «Entrar», conservando el destino | iniciando sesión | `src/hooks/useCargaLista.js`, `src/components/IsPrivate.jsx` |
| Cambiar contraseña | las nuevas no coinciden | «Las contraseñas nuevas no coinciden.», sin llamar a la API | sí | `src/components/profile/TuCuenta.jsx:CambiarContrasena` |
| Cambiar contraseña / borrar cuenta | 400, 403, 409 o 429 | `errorMessage` del servidor en el formulario; la sesión sigue | sí | `src/components/profile/TuCuenta.jsx` |
| Cambiar contraseña / borrar cuenta | 401 | cierra sesión y abre «Entrar» | iniciando sesión | `src/components/profile/TuCuenta.jsx:useEnvio` |
| Cambiar contraseña / borrar cuenta | otro estado o error de red | «No hemos podido confirmar el cambio. Inténtalo de nuevo.» / «No hemos podido confirmar el borrado. Inténtalo de nuevo.» El error no se escribe en la consola porque contiene la contraseña | sí | `src/components/profile/TuCuenta.jsx` |
| Contadores del perfil | cualquiera | contadores a 0 (solo `console.log`) | recargando | `src/pages/Profile.jsx:fetchStats` |

Todos los 404 de la API llegan como `{ errorMessage }` (issue #26). La pregunta «¿Había sitio?» del mapa muestra ese `errorMessage` (p. ej. «Calle no encontrada») o «No se ha podido enviar la respuesta.» (`src/components/mapa-publico/PreguntaVecinal.jsx:responder`).

`src/utils/carValidation.js` repite en el cliente las comprobaciones del servidor para `modelo` y `matricula` (según su comentario).

## Hallazgos

- El tratamiento de 401 anterior solo se aplica a la carga de las tres listas y a los formularios de «Tu cuenta». El interceptor de `config.service.js` añade la cabecera y no cambia cómo se tratan los fallos en otras acciones. Si el token cambió antes de recibir el 401, la sesión nueva se conserva y la lista permite «Reintentar».
- `Signup` trata el 409 (usuario o email repetido) como error genérico y navega a `/error`, aunque el servidor envía un `errorMessage` legible.
- `/error` muestra «Algo ha salido mal» y las rutas desconocidas, «Página no encontrada». Ambas ofrecen «Volver al mapa» (`/`) y respetan el tema elegido.
