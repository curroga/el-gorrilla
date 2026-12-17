---
title: Coches (UI)
owner: curroga
sources:
  - src/components/cars/**
  - src/utils/carValidation.js
  - src/services/cars.service.js
verified: 580de48
status: current
---

# Coches (UI)

Gestión de los vehículos del usuario: listar, añadir, editar y borrar. Aparcar un coche en una calle se hace desde el detalle de la calle, ver [calles](../calles/README.md). El modelo `Cars` y las reglas de propiedad están en [coches en el servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/coches/README.md).

- Ver mis vehículos (modelo, matrícula, color).
- Añadir un vehículo con modelo y matrícula obligatorios.
- Editar o borrar un vehículo.

## Pantallas

| Ruta / lugar | Pantalla | Llamadas a la API | Código |
|---|---|---|---|
| `/cars` (privada) | «Mis Vehículos»: contadores, tarjetas, estado vacío | `GET /car`, `PATCH /car/:carId`, `DELETE /car/:carId` | `src/components/cars/CarList.jsx` |
| pestaña en `/profile` | El mismo `CarList` | igual | `src/pages/Profile.jsx` |
| modal en `CarList` | «Agregar Nuevo Vehículo» | `POST /car` | `src/components/cars/AddCars.jsx` |
| tarjeta | Vista y edición en línea de un coche | — (delegan en `CarList`) | `src/components/cars/InfoCard.jsx` |

`src/services/cars.service.js` también exporta `getCarsDetailsService` (`GET /car/:carId`), que ningún componente usa. Contrato: [Readme del servidor](https://github.com/curroga/el-gorrilla-server/blob/master/Readme.md#endpoints-de-la-api).

## Componentes (C4 nivel 3)

```mermaid
flowchart TB
    subgraph spa["SPA React"]
        list["CarList"]
        add["AddCars"]
        card["InfoCard"]
        val["carValidation.carFormError"]
        svc["cars.service"]
    end
    api["API /api/car (externo)"]

    list --> add
    list --> card
    add --> val
    card --> val
    add -->|"createCarsService"| svc
    list -->|"get, update, delete"| svc
    svc --> api
```

| Componente | Responsabilidad | Código |
|---|---|---|
| `CarList` | Carga `GET /car`; borra y edita llamando al servicio y actualiza la lista local sin volver a pedirla; tras crear, vuelve a pedirla (`actualizarLista = getData`). | `src/components/cars/CarList.jsx:getData`, `handleDelete`, `handleUpdate` |
| `AddCars` | Formulario `{ modelo, matricula, color }`; valida con `carFormError` antes de enviar; muestra `errorMessage` del servidor o «No se pudo agregar el vehículo». | `src/components/cars/AddCars.jsx:handleSubmit` |
| `InfoCard` | Alterna vista y formulario (`isEdit`); valida con `carFormError` y llama a `onUpdate(item._id, newCar)`. | `src/components/cars/InfoCard.jsx` |
| `carFormError` | Devuelve «El modelo es obligatorio» o «La matrícula es obligatoria» si faltan o están en blanco; si no, cadena vacía. | `src/utils/carValidation.js:carFormError` |

## Depende de / lo usan

- Usa: API `/api/car`.
- Lo usan: `Profile` (pestaña Vehículos), `CarListNombre` en el detalle de calle (usa `getAllCarsService` directamente, ver [calles](../calles/README.md)).

## Archivos omitidos

- `states.md`: el coche no tiene ciclo de vida en la UI más allá de vista/edición (`InfoCard.isEdit`); si está aparcado lo decide el servidor y se ve en [calles](../calles/states.md).
- `data.md`: el modelo de datos es del servidor.

## Ver también

[Flujos](flows.md) · [Errores en la UI](../../operations/errors.md)

## Hallazgos

- `InfoCard.handleClickUpdateCar` cierra el formulario (`setIsEdit(false)`) sin esperar a `onUpdate`; si el `PATCH` falla, `CarList.handleUpdate` navega a `/error`.
- El modal de `AddCars` no se cierra ni se vacía tras crear el coche (`AddCars.handleSubmit`, `CarList`).
- Las tarjetas muestran siempre «Estado: Activo» y el contador «Activos» es igual al total (`InfoCard.jsx`, `CarList.jsx`); no hay un campo de estado detrás.
- `InfoCard` define `FormEdit` dentro del propio componente; cada render de `InfoCard` crea un componente nuevo.

  > Inferred: si `InfoCard` se vuelve a renderizar mientras se edita, se pierde lo escrito.
