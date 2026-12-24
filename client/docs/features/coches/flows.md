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

Sin reintentos automáticos ni timeout configurado (`src/services/config.service.js`). Si falla `GET /car`, «Reintentar» vuelve a pedir la lista sin recargar la página. Un 401 de la sesión vigente cierra sesión y abre «Entrar»; [el destino se conserva](../sesion/flows.md#salir). La validación y la propiedad del coche las hace el servidor: [coches en el servidor](../../../../server/docs/features/coches/README.md).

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
            API-->>F: errorMessage opcional (400 formato de matrícula, 409 matrícula repetida…)
            F-->>U: errorMessage en el formulario o No se pudo agregar el vehículo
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
        C->>L: await onUpdate(id, newCar)
        L->>API: PATCH /car/:carId
        alt 2xx
            L-->>U: actualiza la tarjeta en memoria (matrícula normalizada)
            C->>C: isEdit = false
        else 400 o 409 con errorMessage
            L-->>C: relanza el error
            C-->>U: errorMessage en el formulario, sigue editando
        else otro error
            L-->>U: navigate /error
        end
    end
    U->>C: Eliminar
    C-->>U: ¿Eliminar este coche?
    U->>C: confirma en el diálogo
    C->>L: onDelete(id)
    L->>API: DELETE /car/:carId
    alt 2xx
        L-->>U: quita la tarjeta en memoria
    else error
        L-->>U: navigate /error
    end
```

Código: `src/components/cars/InfoCard.jsx:FormEdit.handleSubmit`, `src/components/cars/CarList.jsx:handleUpdate`, `handleDelete`, `src/components/cars/matricula.js`. Borrar pide confirmación (`DialogoEliminarCoche.jsx`); cancelar no envía nada.

Qué pasa en el servidor al borrar un coche aparcado lo decide el servidor; el cliente no vuelve a pedir ninguna calle. Ver [aparcamiento en el servidor](../../../../server/docs/features/aparcamiento/README.md).
