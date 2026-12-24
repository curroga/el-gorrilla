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

Gestión de los vehículos del usuario: listar, añadir, editar y borrar. Aparcar un coche en una calle se hace desde el detalle de la calle, ver [calles](../calles/README.md). El modelo `Cars` y las reglas de propiedad están en [coches en el servidor](../../../../server/docs/features/coches/README.md).

- Ver mis vehículos (modelo, matrícula, color).
- Añadir un vehículo con modelo y matrícula obligatorios.
- Editar un vehículo, o borrarlo tras confirmarlo.

## Pantallas

| Ruta / lugar | Pantalla | Llamadas a la API | Código |
|---|---|---|---|
| `/cars` (privada) | «Mis coches»: total, tarjetas y estado vacío | `GET /car`, `PATCH /car/:carId`, `DELETE /car/:carId` | `src/components/cars/CarList.jsx` |
| pestaña en `/profile` | El mismo `CarList` | igual | `src/pages/Profile.jsx` |
| diálogo en `CarList` | «Agregar Nuevo Vehículo»; se cierra con «Cerrar» o Escape | `POST /car` | `src/components/cars/AddCars.jsx` |
| tarjeta | Vista y edición en línea de un coche | — (delegan en `CarList`) | `src/components/cars/InfoCard.jsx` |

`src/services/cars.service.js` también exporta `getCarsDetailsService` (`GET /car/:carId`), que ningún componente usa. Contrato: [Readme del servidor](../../../../server/Readme.md#endpoints-de-la-api).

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
| `CarList` | Carga `GET /car`; borra y edita llamando al servicio y actualiza la lista local sin volver a pedirla; tras crear, vuelve a pedirla. Si falla la carga, muestra el error y permite reintentar sin recargar la página; un 401 de la sesión vigente abre «Entrar». | `src/hooks/useCargaLista.js`, `src/components/cars/CarList.jsx:handleDelete`, `handleUpdate` |
| `AddCars` | Formulario `{ modelo, matricula, color }`; valida con `carFormError` antes de enviar; muestra `errorMessage` del servidor (p. ej. 400 de formato o 409 de matrícula repetida) o «No se pudo agregar el vehículo». | `src/components/cars/AddCars.jsx:handleSubmit` |
| `InfoCard` | Alterna vista y formulario (`isEdit`); valida con `carFormError`, espera `onUpdate(item._id, newCar)` y solo vuelve a la tarjeta si se guarda; si no, muestra el `errorMessage` y sigue editando. | `src/components/cars/InfoCard.jsx` |
| `DialogoEliminarCoche` | Pide confirmación antes de borrar y dice qué coche es. El foco empieza en «Cancelar»; Escape también cancela. | `src/components/cars/DialogoEliminarCoche.jsx` |
| `matricula.js` | Texto de ayuda del formato («De 4 a 10 letras y números, con al menos un número. Ej.: 1234 BCD») y normalización para mostrar la matrícula editada como la guarda el servidor. | `src/components/cars/matricula.js` |
| `carFormError` | Devuelve «El modelo es obligatorio» o «La matrícula es obligatoria» si faltan o están en blanco; si no, cadena vacía. | `src/utils/carValidation.js:carFormError` |

## Depende de / lo usan

- Usa: API `/api/car`.
- Lo usan: `Profile` (pestaña Vehículos), `CarListNombre` en el detalle de calle (usa `getAllCarsService` directamente, ver [calles](../calles/README.md)).

## Archivos omitidos

- `states.md`: el coche no tiene ciclo de vida en la UI más allá de vista/edición (`InfoCard.isEdit`); si está aparcado lo decide el servidor y se ve en [calles](../calles/states.md).
- `data.md`: el modelo de datos es del servidor.

## Ver también

[Flujos](flows.md) · [Errores en la UI](../../operations/errors.md)

## Comportamiento del formulario

- Bajo el campo «Matrícula» de ambos formularios se indica el formato aceptado (`aria-describedby`). El formato y la unicidad los decide el servidor.
- Al guardar una edición se vuelve a la tarjeta con la matrícula normalizada (mayúsculas, sin espacios ni guiones). Si el `PATCH` responde `400` o `409` con `errorMessage`, el mensaje aparece en el formulario y se sigue editando; cualquier otro fallo abre `/error`.
- Al añadir, un `400` o `409` muestra el `errorMessage` en el diálogo y conserva lo escrito.
- Después de registrar un coche, la lista se actualiza y el diálogo conserva lo escrito hasta que se cierra.
- Las tarjetas muestran modelo, matrícula y color. El total cuenta registros; no indica cuántos coches están aparcados.
