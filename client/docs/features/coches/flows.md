---
title: Coches (UI) — flujos
owner: curroga
sources:
  - src/components/cars/AddCars.jsx
  - src/components/cars/CarList.jsx
  - src/components/cars/InfoCard.jsx
  - src/utils/carValidation.js
verified: 580de48
status: current
---

# Flujos de coches

Sin reintentos ni timeout configurado (`src/services/config.service.js`). La validación y la propiedad del coche las hace el servidor: [coches en el servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/coches/README.md).

## Añadir un coche

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant F as AddCars
    participant L as CarList
    participant API
    U->>F: modelo, matrícula, color, Agregar
    F->>F: carFormError
    alt falta modelo o matrícula
        F-->>U: mensaje de validación, sin petición
    else válido
        F->>API: POST /car
        alt 2xx
            API-->>F: ok
            F->>L: actualizarLista()
            L->>API: GET /car
            API-->>L: lista
            L-->>U: tarjeta nueva
        else error
            API-->>F: errorMessage opcional
            F-->>U: errorMessage o No se pudo agregar el vehículo
        end
    end
```

Código: `src/components/cars/AddCars.jsx:handleSubmit`, `src/utils/carValidation.js:carFormError`.

## Editar y borrar

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant C as InfoCard
    participant L as CarList
    participant API
    U->>C: Editar, cambia campos, Guardar
    C->>C: carFormError
    alt inválido
        C-->>U: mensaje, sigue editando
    else válido
        C->>L: onUpdate(id, newCar)
        C->>C: isEdit = false
        L->>API: PATCH /car/:carId
        alt 2xx
            L-->>U: actualiza la tarjeta en memoria
        else error
            L-->>U: navigate /error
        end
    end
    U->>C: Eliminar
    C->>L: onDelete(id)
    L->>API: DELETE /car/:carId
    alt 2xx
        L-->>U: quita la tarjeta en memoria
    else error
        L-->>U: navigate /error
    end
```

Código: `src/components/cars/InfoCard.jsx:FormEdit.handleSubmit`, `src/components/cars/CarList.jsx:handleUpdate`, `handleDelete`. Borrar no pide confirmación.

Qué pasa en el servidor al borrar un coche aparcado lo decide el servidor; el cliente no vuelve a pedir ninguna calle. Ver [aparcamiento en el servidor](https://github.com/curroga/el-gorrilla-server/blob/master/docs/features/aparcamiento/README.md).
