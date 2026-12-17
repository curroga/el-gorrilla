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

Listado y mapa de calles con sus plazas, detalle de una calle, favoritos, aparcar y retirar coches propios y, para administradores, crear, editar y borrar calles. El modelo de datos, el cálculo de ocupación y la lógica de aparcamiento viven en el servidor: [calles](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/calles/README.md) y [aparcamiento](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/aparcamiento/README.md). Los términos (calle, plaza, ocupados externos…) están en el [glosario del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/glossary.md).

- Ver todas las calles en una lista filtrable y, opcionalmente, en un mapa.
- Ver el detalle de una calle: plazas, coches aparcados y ubicación.
- Marcar o desmarcar una calle como favorita.
- Aparcar un coche propio en la calle o retirarlo.
- (Admin) Crear una calle en un asistente de dos pasos, editarla o borrarla.

## Pantallas

Todas son privadas (`IsPrivate`, `src/App.js`).

| Ruta / lugar | Pantalla | Qué muestra | Llamadas a la API | Código |
|---|---|---|---|---|
| `/calles` | Lista de calles | Tarjetas con total de plazas, libres y ocupadas; buscador; botón «Ver Mapa»; botón «Añadir Calle» solo si `isAdminIn` | `GET /calle` | `src/pages/calles/CallesList.jsx` |
| modal en `/calles` | Asistente «Agregar Nueva Calle» (admin) | Paso 1 nombre y plazas, paso 2 ubicación en el mapa | `POST /calle` | `src/components/calles/AddCalles.jsx` |
| `/calles/:calleId/details` | Detalle | Estadísticas, coches aparcados («Tu coche» si `owner === user._id`), botón de favorito, mis vehículos con «Aparcar»/«Retirar», mapa; «Editar» y «Eliminar» solo si `isAdminIn` | `GET /calle/:calleId`, `GET /calle/favoritos`, `POST`/`DELETE /calle/favoritos/:calleId`, `DELETE /calle/:calleId`, `GET /car`, `POST`/`DELETE /calle/:calleId/coches/:cocheId` | `src/pages/calles/CallesDetails.jsx`, `src/components/cars/CarListNombre.jsx` |
| `/calles/:calleId/edit` | Edición (admin; la ruta no comprueba el rol en el cliente) | Nombre, nº de aparcamientos, «Ocupados por coches fuera de la app» y marcador arrastrable | `GET /calle/:calleId`, `PATCH /calle/:calleId` con `{ name, numAparcamientos, ocupadosExternos, positionMarker }` | `src/pages/calles/CallesEdit.jsx` |
| pestaña en `/profile` | Calles favoritas | Lista enlazada a cada detalle | `GET /calle/favoritos` | `src/components/calles/ListaFavoritos.jsx` |

Cada función de `src/services/calles.service.js` corresponde a un endpoint (`getAllCallesService`, `createCallesService`, `getCallesDetailsService`, `updateCallesService`, `deleteCallesService`, `getCallesFavoritas`, `updateCallesFavoritasService`, `deleteCallesFavoritasService`, `updateCochesEnCallesService`, `deleteCochesEnCallesService`). Contrato: [Readme del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/Readme.md#endpoints-de-la-api).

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
| `AddCalles` | Asistente de dos pasos (`currentStep` 1 y 2). Valida nombre no vacío y plazas `> 0`; envía `{ name, numAparcamientos: parseInt(...), positionMarker }`. Posición inicial `[37.17913079459059, -5.775956770000562]`. | `src/components/calles/AddCalles.jsx:handleSubmit` |
| `MapView` | Un marcador por calle con total y libres; centro fijo `[37.17913079459059, -5.775956770000562]`, zoom 14. | `src/components/maps/MapView.jsx` |
| `MapWithClickable` | Clic en el mapa → `updatePosition([lat, lng])`; muestra las calles existentes. | `src/components/maps/MapWithClickable.jsx:LocationDetector` |
| `CallesDetails` | Detalle, favorito (`isFavorite` calculado buscando `calleId` en `GET /calle/favoritos`), borrado con confirmación, estadísticas. | `src/pages/calles/CallesDetails.jsx` |
| `CarListNombre` | Lista los coches del usuario (`GET /car`); un coche está «Aquí» si su `_id` está en `details.coches`. «Aparcar» / «Retirar» llaman al servicio y refrescan el detalle con `actualizar` (= `CallesDetails.getData`). | `src/components/cars/CarListNombre.jsx:handleAparcar`, `handleQuitar` |
| `MapViewDetails` | Mapa centrado en `positionMarker`, zoom 17; el popup lista los coches del usuario aparcados ahí. | `src/components/maps/MapViewDetails.jsx` |
| `CallesEdit` | Formulario de edición; envía `ocupadosExternos` y no `numOcupados`/`numLibres` («ocupados y libres los calcula el servidor», comentario en `handleUpdate`). | `src/pages/calles/CallesEdit.jsx:handleUpdate` |
| `MapWithDrag` | Marcador arrastrable; en `dragend` actualiza `coordinates`. | `src/components/maps/MapWithDrag.jsx:handleDragMarker` |
| `ListaFavoritos` | Tarjeta con enlaces a las calles favoritas. | `src/components/calles/ListaFavoritos.jsx` |

> Inferred: el admin no tiene una pantalla aparte; las acciones de admin se muestran u ocultan con `isAdminIn` dentro de las mismas pantallas, y el servidor es quien rechaza la acción si el usuario no es admin.

## Depende de / lo usan

- Usa: API `/api/calle` y `/api/car`, [sesión](../sesion/README.md) (`isAdminIn`, `isLoggedIn`, `user`), teselas de OpenStreetMap.
- Lo usan: [Profile](../sesion/README.md) (pestaña de favoritos). Los coches se gestionan en [coches](../coches/README.md).

## Ver también

[Flujos](flows.md) · [Estados](states.md) · [Errores en la UI](../../operations/errors.md) · Decisiones de aparcamiento con transacciones y ocupación calculada al leer: [ADR del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/adr/)

## Hallazgos

- **Plazas libres mal calculadas en la UI.** `CallesList.jsx` (tarjetas), `CallesDetails.jsx` (`plazasLibres`), `MapView.jsx` y `MapViewDetails.jsx` calculan `numAparcamientos - coches.length - numOcupados + numLibres`. Según el Readme del servidor, `numOcupados` ya es `coches + ocupadosExternos` y `numLibres` ya son las plazas libres (`numAparcamientos - numOcupados`, nunca menos de 0). Ejemplo con 10 plazas, 2 coches y 1 ocupado externo: el servidor envía `numOcupados = 3` y `numLibres = 7`; la UI muestra `10 - 2 - 3 + 7 = 12` libres. El indicador «Disponible»/«Completo» usa el mismo valor. Los datos de prueba (`src/test/mocks/handlers.js:mockCalle`, `numOcupados: 0`, `numLibres: 0`) no detectan el error.
- La estadística «Ocupadas» muestra `coches.length` y deja fuera `ocupadosExternos` (`CallesList.jsx`, `CallesDetails.jsx`).
- La estadística «Ajuste admin» del detalle muestra `details.numOcupados` (coches + externos), no el ajuste `ocupadosExternos` (`CallesDetails.jsx`).
- El buscador distingue mayúsculas y solo busca por prefijo (`String.prototype.startsWith`).
- `CallesEdit` envía `numAparcamientos` y `ocupadosExternos` tal como salen del input (`e.target.value`, cadenas) y, ante cualquier error (también un 400 de validación), navega a `/error` y se pierden los cambios.
- `/calles/:calleId/edit` no comprueba `isAdminIn`; un usuario no admin puede abrir el formulario (el `PATCH` lo rechaza el servidor y la UI acaba en `/error`).
