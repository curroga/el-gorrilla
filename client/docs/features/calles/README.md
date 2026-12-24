---
title: Calles (UI)
owner: curroga
sources:
  - src/pages/calles/**
  - src/components/calles/**
  - src/components/maps/**
  - src/components/cars/CarListNombre.jsx
  - src/services/calles.service.js
  - src/test/mocks/handlers.js
verified: 580de48
status: current
---

# Calles (UI)

Listado y mapa privados de calles con su capacidad, detalle de una calle, favoritos, aparcar y retirar coches propios y, para administradores, crear, editar y borrar calles. El modelo de datos, el cálculo de ocupación y la lógica de aparcamiento viven en el servidor: [calles](../../../../server/docs/features/calles/README.md) y [aparcamiento](../../../../server/docs/features/aparcamiento/README.md). Los términos (calle, plaza, ocupados externos…) están en el [glosario del servidor](../../../../server/docs/glossary.md).

- Ver todas las calles en una lista filtrable y, opcionalmente, en un mapa.
- Ver el detalle de una calle: capacidad, coches propios aparcados y ubicación. El administrador ve además el modelo, color y matrícula parcial de los coches ajenos aparcados.
- Marcar o desmarcar una calle como favorita.
- Aparcar un coche propio en la calle o retirarlo.
- (Admin) Crear una calle en un asistente de dos pasos, editarla o borrarla, y dibujar su trazado: la línea con la que se pinta en el mapa público.

## Pantallas

Todas son privadas (`IsPrivate`, `src/App.js`). La capacidad describe la calle, no cuántas plazas quedan libres. La lista, el detalle y los mapas privados no muestran recuentos de libres ni etiquetas «Disponible»/«Completo». El mapa público de `/` es una pantalla aparte.

| Ruta / lugar | Pantalla | Qué muestra | Llamadas a la API | Código |
|---|---|---|---|---|
| `/calles` | Lista de calles | Tarjetas con capacidad; buscador; botón «Ver mapa»; botón «Añadir calle» solo si `isAdminIn` | `GET /calle` | `src/pages/calles/CallesList.jsx` |
| modal en `/calles` | Asistente «Añadir calle» (admin) | Paso 1 nombre, capacidad y ocupados por coches de fuera de la app (opcional), paso 2 marcador y trazado en el mapa; el `errorMessage` de un `400` se muestra en el formulario | `POST /calle` | `src/components/calles/AddCalles.jsx` |
| `/calles/:calleId/details` | Detalle | Capacidad, ajuste de coches externos solo para admin, coches propios («Tu coche») y, solo para admin, modelo, color y matrícula parcial de ajenos, botón de favorito, mis vehículos con «Aparcar»/«Retirar», mapa con el trazado si lo tiene; «Editar» y «Eliminar» solo si `isAdminIn` | `GET /calle/:calleId`, `GET /calle/favoritos`, `POST`/`DELETE /calle/favoritos/:calleId`, `DELETE /calle/:calleId`, `GET /car`, `POST`/`DELETE /calle/:calleId/coches/:cocheId` | `src/pages/calles/CallesDetails.jsx`, `src/components/cars/CarListNombre.jsx` |
| `/calles/:calleId/edit` | Edición (solo admin; quien no lo sea vuelve al detalle de la calle sin pedir datos) | Nombre, nº de aparcamientos, «Ocupados por coches fuera de la app» marcador arrastrable o selección con el centro del mapa, y trazado | `GET /calle/:calleId`, `PATCH /calle/:calleId` con `{ name, numAparcamientos, ocupadosExternos, positionMarker }` y `trazado` solo si ha cambiado | `src/pages/calles/CallesEdit.jsx` |
| pestaña en `/profile` | Calles favoritas | Lista enlazada a cada detalle | `GET /calle/favoritos` | `src/components/calles/ListaFavoritos.jsx` |

Cada función de `src/services/calles.service.js` corresponde a un endpoint (`getAllCallesService`, `createCallesService`, `getCallesDetailsService`, `updateCallesService`, `deleteCallesService`, `getCallesFavoritas`, `updateCallesFavoritasService`, `deleteCallesFavoritasService`, `updateCochesEnCallesService`, `deleteCochesEnCallesService`). Contrato: [Readme del servidor](../../../../server/Readme.md#endpoints-de-la-api).

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    subgraph spa["SPA React"]
        list["CallesList"]
        search["Search"]
        add["AddCalles"]
        mapview["MapView"]
        mapclick["MapWithClickable"]
        det["CallesDetails"]
        mapdet["MapViewDetails"]
        cln["CarListNombre"]
        edit["CallesEdit"]
        mapdrag["MapWithDrag"]
        editor["EditorMapa"]
        fav["ListaFavoritos"]
        csvc["calles.service"]
        carsvc["cars.service"]
    end
    api["API /api/calle y /api/car (externo)"]
    osm["Teselas OpenStreetMap"]

    list --> search
    list --> add
    list --> mapview
    add --> mapclick
    det --> mapdet
    det --> cln
    edit --> mapdrag
    mapclick --> editor
    mapdrag --> editor
    list --> csvc
    add --> csvc
    det --> csvc
    cln --> csvc
    cln --> carsvc
    edit --> csvc
    fav --> csvc
    csvc --> api
    carsvc --> api
    mapview --> osm
```

| Componente | Responsabilidad | Código |
|---|---|---|
| `CallesList` | Carga todas las calles, filtra por prefijo del nombre (`eachCalle.name.startsWith(filterQuery)`, distingue mayúsculas), alterna mapa y modal de alta. Pasa `getData` a `AddCalles` para refrescar tras crear. | `src/pages/calles/CallesList.jsx:filterCalles`, `getData` |
| `Search` | Input controlado que llama a `filterCalles` en cada cambio. | `src/components/calles/Search.jsx` |
| `AddCalles` | Asistente de dos pasos (`currentStep` 1 y 2). Valida nombre no vacío y plazas `> 0`; envía `{ name, numAparcamientos: parseInt(...), positionMarker }` y, si se ha dibujado, `trazado`. Si se dibuja sin colocar el marcador, este va al punto medio del trazado. Posición inicial `[37.17913079459059, -5.775956770000562]`. | `src/components/calles/AddCalles.jsx:handleSubmit` |
| `MapView` | Un marcador por calle con nombre y capacidad; centro fijo `[37.17913079459059, -5.775956770000562]`, zoom 14. | `src/components/maps/MapView.jsx` |
| `MapWithClickable` | Clic en el mapa o «Usar el centro del mapa» → `updatePosition([lat, lng])`; muestra las calles existentes. | `src/components/maps/MapWithClickable.jsx`, `src/components/maps/MapaCalle.jsx` |
| `CallesDetails` | Detalle, favorito (`isFavorite` calculado buscando `calleId` en `GET /calle/favoritos`), borrado con confirmación y capacidad. | `src/pages/calles/CallesDetails.jsx` |
| `CarListNombre` | Lista los coches del usuario (`GET /car`); un coche está «Aquí» si su `_id` está en la lista de coches propios aparcados que pasa `CallesDetails`. «Aparcar» / «Retirar» llaman al servicio y refrescan el detalle con `actualizar` (= `CallesDetails.getData`). | `src/components/cars/CarListNombre.jsx:handleAparcar`, `handleQuitar` |
| `EditorMapa` | Mapa de los dos formularios, con dos modos: «Colocar el marcador» y «Dibujar el trazado» ([flujo](flows.md#dibujar-el-trazado-admin)). `trazado.js` decide qué se envía. | `src/components/maps/EditorMapa.jsx`, `src/components/maps/trazado.js` |
| `MapViewDetails` | Pinta el trazado y lo encuadra; sin él, mapa centrado en `positionMarker`, zoom 17; el popup lista los coches del usuario aparcados ahí. | `src/components/maps/MapViewDetails.jsx` |
| `CallesEdit` | Formulario de edición; envía `ocupadosExternos` y no `numOcupados`/`numLibres` («ocupados y libres los calcula el servidor», comentario en `handleUpdate`). | `src/pages/calles/CallesEdit.jsx:handleUpdate` |
| `MapWithDrag` | Marcador arrastrable o selección con el centro del mapa; ambas actualizan `coordinates`. | `src/components/maps/MapWithDrag.jsx:handleDragMarker` |
| `ListaFavoritos` | Tarjeta con enlaces a las calles favoritas. | `src/components/calles/ListaFavoritos.jsx` |

> Inferred: el admin no tiene una pantalla aparte; las acciones de admin se muestran u ocultan con `isAdminIn` dentro de las mismas pantallas, y el servidor es quien rechaza la acción si el usuario no es admin.

## Depende de / lo usan

- Usa: API `/api/calle` y `/api/car`, [sesión](../sesion/README.md) (`isAdminIn`, `isLoggedIn`, `user`), teselas de OpenStreetMap.
- Lo usan: [Profile](../sesion/README.md) (pestaña de favoritos). Los coches se gestionan en [coches](../coches/README.md).

## Ver también

[Flujos](flows.md) · [Estados](states.md) · [Errores en la UI](../../operations/errors.md) · Decisiones de aparcamiento con transacciones y ocupación calculada al leer: [ADR del servidor](../../../../server/docs/adr/)

## Hallazgos

- El buscador distingue mayúsculas y solo busca por prefijo (`String.prototype.startsWith`).
- `CallesEdit` envía `numAparcamientos` y `ocupadosExternos` tal como salen del input (`e.target.value`, cadenas). Un `400` muestra el `errorMessage` del servidor en el formulario (o «No se pudo guardar la calle. Revisa los datos.») y conserva lo escrito; un `403` vuelve al detalle; otro error navega a `/error` (issue #6).
- `/calles/:calleId/edit` comprueba `isAdminIn`: un usuario que no es admin vuelve al detalle de la calle sin pedir sus datos (issue #6). El servidor sigue rechazando el `PATCH` con `403`.
