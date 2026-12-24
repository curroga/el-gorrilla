---
title: Calles (UI) — flujos
owner: curroga
sources:
  - src/pages/calles/**
  - src/components/calles/AddCalles.jsx
  - src/components/maps/EditorMapa.jsx
  - src/components/maps/trazado.js
  - src/components/cars/CarListNombre.jsx
  - src/services/calles.service.js
verified: 580de48
status: current
---

# Flujos de calles

Lo que pasa en el servidor en cada llamada (transacciones al aparcar, cálculo de ocupación) está en los flujos del servidor: [calles](../../../../server/docs/features/calles/README.md) y [aparcamiento](../../../../server/docs/features/aparcamiento/README.md). El botón «Aparcar» no consulta la capacidad ni los recuentos de ocupación. En ningún flujo hay reintentos automáticos ni timeout configurado (`src/services/config.service.js`).

## Ver la lista y el mapa

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant L as CallesList
    participant API
    participant OSM as OpenStreetMap
    U->>L: abre /calles
    L->>API: GET /calle
    alt 200
        API-->>L: lista de calles
        L-->>U: tarjetas y buscador
        U->>L: escribe en el buscador
        L-->>U: filtra en memoria por prefijo
        U->>L: Ver Mapa
        L->>OSM: teselas
        L-->>U: marcadores con nombre y capacidad
    else 401 de la sesión actual
        L-->>U: cerrar sesión y volver a Entrar conservando la ruta
    else otro error
        L-->>U: No se han podido cargar las calles. Reintentar
    end
```

Código: `src/pages/calles/CallesList.jsx` y `src/hooks/useCargaLista.js`.

## Aparcar y retirar un coche

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant D as CallesDetails
    participant C as CarListNombre
    participant API
    U->>D: abre /calles/:calleId/details
    D->>API: GET /calle/:calleId
    API-->>D: calle con coches propios y, para admin, datos parciales de ajenos
    Note over D,C: Solo los coches propios se pasan al control de aparcamiento
    C->>API: GET /car
    API-->>C: mis coches
    U->>C: Aparcar en un coche
    C->>C: loadingCarId, botón deshabilitado
    C->>API: POST /calle/:calleId/coches/:cocheId
    alt 2xx
        API-->>C: ok
        C->>D: actualizar()
        D->>API: GET /calle/:calleId
        API-->>D: calle actualizada
        D-->>U: el coche aparece como Aquí
    else error
        API-->>C: error
        C-->>U: navigate /error
    end
```

Retirar usa `DELETE /calle/:calleId/coches/:cocheId` (`CarListNombre.handleQuitar`). Tanto en la retirada propia como en la administrativa, si el servidor confirma la retirada pero falla la recarga, se muestra «Coche retirado correctamente.» y «No se pudo actualizar la calle.». Se ocultan las acciones sobre datos desactualizados. «Reintentar actualización» repite solo el `GET` de la ficha, nunca el `DELETE`.

Que un coche aparcado en otra calle se mueva a esta lo decide el servidor; el cliente solo vuelve a pedir el detalle. Código: `src/components/cars/CarListNombre.jsx:handleAparcar`, `handleQuitar`; `src/pages/calles/CallesDetails.jsx:getData`.

> Inferred: el botón solo se deshabilita para el coche en curso (`loadingCarId`), así que el usuario puede lanzar a la vez «Aparcar» de dos coches distintos.

## Marcar y desmarcar favorita

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario
    participant D as CallesDetails
    participant API
    D->>API: GET /calle/favoritos
    alt 200
        API-->>D: lista de favoritas
        D-->>U: botón Añadir o Quitar
    else error
        D-->>U: mensaje, sin botón
    end
    U->>D: pulsa el botón
    D->>D: isFavoriteUpdating = true
    alt no era favorita
        D->>API: POST /calle/favoritos/:calleId
    else era favorita
        D->>API: DELETE /calle/favoritos/:calleId
    end
    alt 2xx
        API-->>D: ok
        D-->>U: invierte el botón
    else error
        API-->>D: errorMessage opcional
        D-->>U: mensaje, el botón no cambia
    end
    D->>D: isFavoriteUpdating = false
```

Código: `src/pages/calles/CallesDetails.jsx:getFavoriteState`, `handleToggleFavorite`. Estados en [estados](states.md).

## Crear una calle (admin)

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant L as CallesList
    participant F as AddCalles
    participant API
    A->>L: Añadir calle
    L-->>A: modal con AddCalles
    A->>F: nombre, plazas y, opcional, ocupados por coches de fuera de la app; Continuar
    alt nombre vacío o plazas menor o igual que 0
        F-->>A: aviso en el formulario, sigue en el paso 1
    else válido
        F-->>A: paso 2, mapa
    end
    A->>F: coloca el marcador y, opcional, dibuja el trazado, Crear calle
    F->>API: POST /calle (ocupadosExternos y trazado solo si se rellenaron)
    alt 2xx
        API-->>F: ok
        F->>L: actualizarLista()
        L->>API: GET /calle
        F-->>A: formulario vacío en el paso 1
    else 400 con errorMessage
        API-->>F: {errorMessage}
        F-->>A: aviso en el formulario (role=alert); conserva los datos
    else otro error
        API-->>F: error
        F-->>A: aviso en el formulario Error al crear la calle
    end
```

Código: `src/components/calles/AddCalles.jsx:handleSubmit`; `src/pages/calles/CallesList.jsx:getData`. El modal no se cierra tras crear. El campo de ocupados externos es opcional y se envía como texto; el servidor lo valida (entero `>= 0`, sin superar las plazas) y su `errorMessage` se muestra en el formulario (test `src/components/calles/AddCalles.test.jsx`). Volver con «Anterior» conserva lo escrito para corregirlo.

## Dibujar el trazado (admin)

El trazado es la línea con la que se pinta la calle en el mapa público: una lista de 2 a 100 puntos `[latitud, longitud]` ([datos](../../../../server/docs/features/calles/data.md)). Se dibuja igual al crear y al editar, con **Dibujar el trazado**:

- Cada toque en el mapa añade un punto, de una punta a la otra de la calle. **Añadir punto en el centro** hace lo mismo con el teclado: las flechas mueven el mapa y la cruz marca el sitio.
- Arrastrar un punto lo corrige. **Deshacer** quita el último y **Borrar trazado**, todos.
- Un punto repetido no se añade, y a los 100 se avisa de que es el máximo.
- Con un solo punto no se guarda: «No se ha guardado: el trazado tiene un solo punto.»

| Qué se ha hecho | Qué se envía en `trazado` |
|---|---|
| No tocarlo | nada: el servidor conserva el guardado |
| Dibujarlo o corregirlo | la lista completa, con 6 decimales |
| Borrarlo | `null`: la calle vuelve a verse como un punto |

Los mapas públicos abiertos lo pintan al momento, sin recargar. Código: `src/components/maps/EditorMapa.jsx`, `src/components/maps/trazado.js:cambioDeTrazado`.

## Editar y borrar una calle (admin)

```mermaid
sequenceDiagram
    autonumber
    actor A as Admin
    participant D as CallesDetails
    participant E as CallesEdit
    participant API
    A->>E: abre /calles/:calleId/edit
    alt no es admin
        E-->>A: vuelve al detalle sin pedir datos
    end
    E->>API: GET /calle/:calleId
    API-->>E: datos, positionMarker y trazado
    A->>E: cambia campos, el marcador o el trazado
    E->>API: PATCH /calle/:calleId
    alt 2xx
        E-->>A: navigate al detalle
    else 400
        E-->>A: errorMessage en el formulario, conserva lo escrito
    else 403
        E-->>A: navigate al detalle
    else otro error
        E-->>A: navigate /error
    end
    A->>D: Eliminar y confirmar
    D->>API: DELETE /calle/:calleId
    alt 2xx
        D-->>A: navigate /calles
    else 409 con coches aparcados
        D-->>A: cierra el diálogo y muestra el aviso sin salir del detalle
    else otro error
        D-->>A: navigate /error
    end
```

Si hay coches aparcados, el aviso es «Retira los coches aparcados antes de borrar la calle.». En «Coches aparcados», el administrador puede elegir «Retirar coche» junto a un coche ajeno y confirmar «Sí, retirar». El diálogo solo muestra el mismo modelo, color y matrícula parcial del listado. La confirmación envía `DELETE /calle/:calleId/coches/:cocheId` solo para ese coche; si se retira, se vuelve a cargar el detalle. Si falla la retirada, se muestra un aviso y se mantiene el detalle anterior. Los coches propios se siguen gestionando en «Mis Vehículos». Borrar la calle requiere otra acción explícita con su propia confirmación.

Código: `src/pages/calles/CallesEdit.jsx:getData`, `handleUpdate`; `src/pages/calles/CallesDetails.jsx:handleDelete`, `retirarCoche`.
