---
title: Calles (UI) — estados
owner: curroga
sources:
  - src/pages/calles/CallesDetails.jsx
  - src/components/calles/AddCalles.jsx
verified: 580de48
status: current
---

# Estados de la UI de calles

La calle no tiene un campo de estado en el servidor; su ocupación se calcula al leer (ver [calles en el servidor](../../../../server/docs/features/calles/README.md)). Aquí solo se documentan los ciclos de vida de la UI.

## Botón de favorito (`CallesDetails`)

Estado: `isFavorite` (`null` | `false` | `true`) e `isFavoriteUpdating` en `src/pages/calles/CallesDetails.jsx`.

```mermaid
stateDiagram-v2
    [*] --> Desconocido: montaje con sesion
    Desconocido --> NoFavorita: calleId no esta en favoritos
    Desconocido --> Favorita: calleId esta en favoritos
    Desconocido --> Desconocido: GET falla
    NoFavorita --> Guardando: clic
    Favorita --> Guardando: clic
    Guardando --> Favorita: POST ok
    Guardando --> NoFavorita: DELETE ok
    Guardando --> NoFavorita: POST falla
    Guardando --> Favorita: DELETE falla
```

| Desde | Hacia | Disparador | Guarda | Código |
|---|---|---|---|---|
| — | Desconocido (`null`) | montaje | `isLoggedIn` | `useEffect(..., [isLoggedIn])` → `getFavoriteState` |
| Desconocido | NoFavorita / Favorita | `GET /calle/favoritos` resuelve | `favoritas.some(calle => calle._id === calleId)` | `getFavoriteState` |
| Desconocido | Desconocido | `GET /calle/favoritos` falla | — | `getFavoriteState` (`setFavoriteError`) |
| NoFavorita / Favorita | Guardando | clic en el botón | botón no deshabilitado | `handleToggleFavorite` (`isFavoriteUpdating = true`) |
| Guardando | Favorita / NoFavorita | respuesta 2xx | — | `handleToggleFavorite` |
| Guardando | estado previo | error | — | `handleToggleFavorite` (`catch`, `favoriteError`) |

En Desconocido el botón no se pinta (`isLoggedIn && isFavorite !== null`); en Guardando está deshabilitado.

## Asistente de alta (`AddCalles`)

Estado: `currentStep` (1 | 2), `isSubmitting` y `errorMessage` (aviso del `400` del servidor) en `src/components/calles/AddCalles.jsx`.

```mermaid
stateDiagram-v2
    [*] --> Paso1
    Paso1 --> Paso1: Continuar con datos invalidos
    Paso1 --> Paso2: Continuar con nombre y plazas mayor que 0
    Paso2 --> Paso1: Anterior
    Paso2 --> Enviando: Crear calle
    Enviando --> Paso1: POST ok, formulario reiniciado
    Enviando --> Paso2: POST falla
```

| Desde | Hacia | Disparador | Guarda | Código |
|---|---|---|---|---|
| Paso1 | Paso2 | «Continuar» | `nameInput.trim()` no vacío y `numAparcamientosInput > 0` | `handleSubmit` |
| Paso2 | Paso1 | «Anterior» | — | `prevStep` |
| Paso2 | Enviando | envío del formulario | misma guarda que en el paso 1; si falla, aviso en el formulario y sigue en Paso2. Con un trazado de un solo punto tampoco se envía | `handleSubmit` |
| Enviando | Paso1 | `POST /calle` 2xx | — | `handleSubmit` (reinicia campos, `setCurrentStep(1)`) |
| Enviando | Paso2 | error | `400` con `errorMessage`: aviso en el formulario (`role="alert"`), datos conservados; otro error: aviso genérico en el mismo sitio | `handleSubmit` (`isSubmitting = false`; el aviso se borra al volver a enviar) |

## Hallazgos

- Si `GET /calle/favoritos` falla, el botón no aparece y no hay forma de reintentar sin recargar la página.
- En Desconocido, si `isLoggedIn` es `false` la petición no se lanza; como la ruta es privada (`IsPrivate`), ese caso no se da en la app y solo aparece en los tests (`src/pages/calles/CallesDetails.test.jsx`).
