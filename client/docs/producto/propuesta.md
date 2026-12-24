# El Gorrilla — Propuesta de producto

> **Estado:** propuesta acordada en debate. La fase 1 está en marcha: ver [qué está hecho](#qué-está-hecho).
> **Fecha:** diciembre de 2026.
> **Diseños:** el actual es [`design/system.md`](../../../design/system.md) y `design/mapa-principal/04-calles-con-azulejo.html`, en la raíz del repositorio. Los `design/movil-primero/` que cita esta propuesta están en [`client/design/`](../../design/), el diseño anterior.
> **Para qué sirve:** fijar la visión, el modelo de datos de aparcamiento, los roles y las fases antes de rediseñar el frontend y cambiar el servidor. Es la referencia para las tareas de implementación.

## En una frase

**Tu gorrilla digital:** mira dónde hay sitio en tu barrio antes de dar vueltas, y ayuda a tus vecinos avisando cuando dejas tu plaza.

## Resumen de decisiones

| # | Decisión | Motivo |
|---|---|---|
| D1 | La portada es el **mapa público** de calles; la cuenta se pide solo al **hacer** algo (aparcar, coches, perfil) | Un login de entrada no enseña el valor y espanta a quien llega por primera vez |
| D2 | Diseño **móvil primero** | Quien busca aparcamiento lo hace desde el móvil, a menudo ya en la calle |
| D3 | Se recogen **avisos con hora**, no se cuenta el inventario de coches | Sin cobertura total (cámara) el recuento de coches siempre falla |
| D4 | Se muestran **frases de probabilidad por niveles**, no cifras exactas (salvo recuento reciente) | Ser honestos con el dato mantiene la confianza cuando falla |
| D5 | Cada dato guarda su **fuente** (vecino, gorrilla, admin, estimación, cámara) | La cámara futura se enchufa sin rehacer el modelo |
| D6 | Nuevo rol **gorrilla**, separado del admin | Trabajos distintos, permisos mínimos |
| D7 | Empezar por **pocas calles con muchos vecinos activos** | La densidad por calle importa más que el total de usuarios |
| D8 | Nunca se **reservan ni se venden** plazas | Son vía pública |
| D9 | Tema **claro y oscuro** a elección del usuario; por defecto, **Automático** (sigue al sistema) | Cada tono funciona mejor en un momento: claro a pleno sol, oscuro de noche |

## Qué está hecho

Las decisiones no cambian; esto solo dice por dónde va el mapa rediseñado (detalle en [mapa público](../features/mapa/flujo.md)).

| De la propuesta | Estado |
|---|---|
| D1, D2 · Mapa público de portada, móvil primero, cuenta solo al hacer algo | Hecho, también para escritorio, con un panel lateral |
| D3, D4 · Avisos con hora y frases por niveles | Hecho (niveles 1, 1b, 2 y 3). Sin conexión, los avisos también caducan a los 15 min |
| D9 · Tema claro, oscuro y automático | Hecho. El mapa usa las mismas teselas de OpenStreetMap en los dos temas y las filtra |
| §2 · Hoja deslizable, ficha, volver a la misma calle tras crear la cuenta | Hecho. La hoja tiene cuatro paradas y la ficha, el rótulo de la calle |
| §2 · «El Gorrilla funciona de momento en estas calles de [barrio]» | En parte: el sitio se nombra solo si se define `VITE_ZONA`; no hay un aviso con esa frase |
| §3 · Preguntas a los usuarios | Hecho |
| Añadido en el rediseño | Calles pintadas en todo su trazado, distancia si se da la ubicación y aviso de datos sin conexión |
| D6, §5, §8 · Gorrilla y recuento, traspaso, cámara | Pendiente (fases 2, 3 y 5) |

## 1. Situación actual y problema

- La primera pantalla es un login: quien llega no ve de qué va la app.
- La disponibilidad se calcula como `libres = total − coches de la app − ocupadosExternos` (`server/models/Calles.model.js`). Esa cuenta solo es correcta si se conocen **todos** los coches de la calle. Con usuarios avisando nunca habrá esa cobertura: quien no usa la app aparca y se va sin dejar rastro.
- `ocupadosExternos` lo fija el admin a mano y no caduca: el dato envejece sin que se note.
- Bug conocido: `src/pages/calles/CallesList.jsx` recalcula las plazas libres mezclando campos (`numAparcamientos − coches − numOcupados + numLibres`) en lugar de usar `numLibres`, que ya calcula el servidor.

## 2. Experiencia de usuario

### Recorrido de un usuario nuevo (móvil)

1. Abre la app y ve **el mapa** de las calles activas. Arriba aparece una franja breve con el gancho, que se puede cerrar y no vuelve a salir.
2. Abajo hay una **hoja deslizable** con las calles ordenadas por probabilidad de sitio. Al tocar una calle se abre su ficha: estado, de dónde sale el dato y el botón **"Aparcar aquí"**.
3. Al tocar "Aparcar aquí" sin cuenta aparece un panel: *"Para avisar de que aparcas necesitas una cuenta"* → **Crear cuenta** / **Ya tengo cuenta**. Al terminar vuelve a la misma calle y se completa la acción.
4. Si ya tiene sesión, entra directo al mapa.

### Estructura

- `/` es el mapa público. `/login` y `/signup` siguen existiendo como rutas directas, pero el acceso normal es un panel que se abre desde una acción y devuelve al usuario a lo que estaba haciendo.
- Navegación móvil con barra inferior: **Mapa · Mis coches · Perfil**. Mis coches y Perfil piden cuenta.
- Sin Bootstrap. Un único archivo de tokens CSS. Identidad terracota, crema y tinta (ver `design/system.md`). Iconos SVG en vez de emojis. Contraste AA y estados que no dependen solo del color.

### Tema claro y oscuro

- Tres opciones: **Automático** (por defecto, sigue `prefers-color-scheme` del sistema), **Claro** y **Oscuro**.
- Se elige en **Perfil › Apariencia**. Los visitantes sin cuenta también pueden elegir desde un acceso pequeño en el menú de la portada.
- La elección se guarda en el dispositivo (`localStorage`), así que funciona sin cuenta. Sincronizarla con la cuenta es opcional y se deja para más adelante.
- Implementación: tokens semánticos (`--color-fondo`, `--color-texto`, `--color-accion`, `--estado-libre`…) cuyos valores cambian con `[data-theme]`. Los componentes nunca usan colores directos.
- Un script mínimo en `index.html` aplica el tema **antes** de que cargue React, para evitar el destello del tema equivocado al abrir.
- El mapa también cambia: teselas claras u oscuras de Leaflet (respetando la atribución y las condiciones del proveedor) y marcadores con los colores de estado de cada tema.
- `meta theme-color` se ajusta para que la barra del navegador móvil acompañe al tema.
- Ambos temas deben cumplir contraste AA (referencias: `design/movil-primero/01-calido.html` y `02-oscuro.html`).

### Con pocas calles

- El mapa dice dónde funciona: *"El Gorrilla funciona de momento en estas calles de [barrio]"*.
- El estado sin datos es una invitación: *"Sin datos todavía · ¿nos ayudas?"*.
- Los datos de **demo** (portfolio) y los **reales** del barrio deben estar separados y no mezclarse nunca.

## 3. Modelo de datos de aparcamiento

### Eventos

Cada acción se guarda como un evento inmutable:

| Campo | Descripción |
|---|---|
| `calle` | Calle a la que se refiere |
| `tipo` | Ver tabla siguiente |
| `valor` | Según el tipo (por ejemplo, número de huecos) |
| `usuario` | Quién lo genera (opcional para la cámara) |
| `fuente` | `vecino`, `gorrilla`, `admin`, `estimacion`, `camara` |
| `fecha` | Momento del evento |

| Tipo | Cuándo se genera | Qué significa |
|---|---|---|
| `aparcado` | El usuario marca "Aparcar aquí" | Había un hueco y ya no está. Cuenta también como `habia_sitio` para la base histórica |
| `hueco_libre` | El usuario avisa "me voy" | Hay un hueco seguro en ese momento |
| `huecos_vistos` | Respuesta a "¿Viste más sitios libres?" tras aparcar | `ninguno`, `pocos` (1-2) o `varios` |
| `habia_sitio` / `no_habia_sitio` | Respuesta de quien llega a una calle con hueco avisado | Confirma o desmiente los avisos y alimenta la base histórica |
| `recuento` | El gorrilla cuenta la calle | Número exacto de huecos libres en ese momento |

`ocupadosExternos` se sustituye por eventos `recuento`, que tienen hora y caducan.

### Niveles de disponibilidad

El servidor calcula el estado de cada calle al consultar, mirando primero la señal más fiable y reciente:

| Nivel | Señal | Lo que muestra la app |
|---|---|---|
| 0 | Cámara (futuro) | "7 libres" |
| 0b | `recuento` reciente ± avisos posteriores | "≈4 libres · contado por Manolo hace 8 min" |
| 1 | `hueco_libre` reciente no consumido | "Hueco avisado hace 3 min" |
| 1b | `huecos_vistos` reciente | "Un vecino vio 1-2 huecos hace 5 min" / "Hace 5 min no había sitio" |
| 2 | Base histórica | "Normalmente hay sitio a esta hora" / "A veces hay sitio" / "Suele estar difícil" |
| 3 | Sin datos | "Sin datos todavía · ¿nos ayudas?" |

**Reglas:**

- **Recuento vivo:** tras un `recuento`, cada `hueco_libre` suma +1 y cada `aparcado` resta −1. Pasados unos 20-30 min sin otro recuento se baja de nivel.
- **Hueco consumido:** un `aparcado` en la misma calle después de un `hueco_libre` lo da por ocupado.
- **Caducidad:** los avisos de hueco y de huecos vistos pierden la mitad de su peso cada ~5 min y dejan de mostrarse a los ~10-15 min.
- **Base histórica** por calle, tipo de día (laborable o fin de semana) y franja de una hora:
  `base = (veces con sitio + 2) / (llegadas + 4)`
  El "+2/+4" equivale a empezar con cuatro visitas imaginarias (dos con sitio), para no fiarse de muy pocos datos. Umbrales iniciales: >65 % "normalmente hay sitio", <35 % "suele estar difícil" y "a veces hay sitio" en medio.

> Todos los tiempos y umbrales son **hipótesis iniciales**. Se ajustan con datos reales del piloto.

**Ejemplo (Calle Feria, martes 10:00):** 9 de 12 llegadas encontraron sitio → `(9+2)/(12+4) = 69 %` → "Normalmente hay sitio". A las 10:02 Ana avisa de que se va → "Hueco avisado hace 0 min". A las 10:06 Luis aparca allí → hueco consumido, vuelve a "Normalmente hay sitio".

### Preguntas a los usuarios

**Al aparcar:** *"¿Viste más sitios libres en [calle]?"* → Ninguno · 1 o 2 · Varios · *Ahora no*.

- Se pregunta **después** de confirmar el aparcamiento; nunca bloquea la acción.
- Solo si la calle no tiene datos de hace menos de ~10 min.
- Como mucho una vez al día por persona; menos si la cierra a menudo.
- Se agradece mostrando el efecto: *"Gracias, 3 vecinos lo verán en los próximos minutos"*.

**Al llegar a una calle con hueco avisado:** *"¿Había sitio?"*

**Si tiene un coche aparcado al abrir la app:** primero *"¿Te vas de [calle]?"*. Si pasa mucho tiempo, *"¿Sigues aparcado en [calle]?"*, para evitar plazas fantasma de coches olvidados.

## 4. Roles

| Rol | Puede | No puede |
|---|---|---|
| **Visitante** | Ver el mapa y el estado de las calles | Avisar ni aparcar |
| **Vecino** | Aparcar, avisar, responder preguntas, gestionar sus coches | Editar calles |
| **Gorrilla** | Todo lo del vecino + `recuento` en **sus** calles | Editar calles; ver coches o matrículas ajenas |
| **Admin** | Crear y editar calles, nombrar y retirar gorrillas, ver la fiabilidad | — |

**Gorrilla:**

- Es la figura del vecino que conoce la calle y ayuda, **no** el aparcacoches informal que cobra propina.
- Se llega por progresión: un vecino cuyos avisos confirman los demás puede ser gorrilla de su calle.
- Varios por zona, para no depender de una sola persona.
- Su **fiabilidad** se mide comparando sus recuentos con las respuestas "¿había sitio?". Si no cuadran, se avisa al admin.

**Reconocimiento:** *"Has ayudado a 12 vecinos a aparcar este mes"*. Sin dinero ni puntos canjeables.

## 5. Traspaso de plaza (fase 3)

Ana avisa "me voy en ~N min"; un vecino cercano dice "la quiero"; Ana ve que va de camino y su coche (modelo y color, **nunca la matrícula**); al llegar, Luis confirma.

| Estado | Pasa a | Cuando |
|---|---|---|
| Publicada | Reclamada | Un vecino dice "la quiero" (solo uno a la vez) |
| Publicada | Hueco avisado | Ana se va sin nadie esperando |
| Publicada / Reclamada | Cancelada | Ana se queda |
| Reclamada | Completada | Luis confirma "aparcado"; Ana suma un vecino ayudado |
| Reclamada | Publicada | Luis renuncia |
| Reclamada | Hueco avisado | Luis no llega dentro de la ventana más un margen |

**Límites:**

- Es un **aviso con preferencia entre vecinos**, no una reserva. Nunca se cobra ni se pide a nadie que bloquee el hueco.
- Solo se muestra la calle, nunca la posición exacta. El contacto va siempre por la app.
- Necesita **notificaciones push**: la web debe ser instalable (PWA). En iPhone solo funcionan si se añade a la pantalla de inicio.

## 6. Fases

| Fase | Contenido | Depende de |
|---|---|---|
| **1 · Arranque** | Mapa público móvil; eventos `aparcado`, `hueco_libre`, `huecos_vistos`, `habia_sitio`/`no_habia_sitio`; niveles 1-3; base histórica; nuevo diseño sin Bootstrap; métricas | Solo del equipo |
| **2 · Comunidad** | Rol gorrilla y `recuento` (nivel 0b); fiabilidad; reconocimiento; push (PWA) | Unos cuantos vecinos activos |
| **3 · Traspaso** | Traspaso de plaza | Densidad de usuarios y push |
| **4 · Inclusión** | Gorrilla con contrato a través de una entidad | Socios y datos del piloto |
| **5 · Cámara** | Recuento automático (nivel 0) | Permisos, recursos y RGPD |

### Arranque sin contactos

- Empezar por 3-5 calles alrededor de donde vive el equipo; el propio equipo hace de primeros vecinos y gorrillas voluntarios.
- Difusión por canales que ya existen: grupos de WhatsApp o Telegram de vecinos, tablones de portal con permiso y comercios del barrio. **No** pegar carteles en farolas ni coches.
- Ir a la asociación de vecinos cuando haya algo funcionando y datos que enseñar.

### Métricas desde el día uno

- Avisos por calle y día.
- Porcentaje de avisos confirmados por `habia_sitio`.
- Respuestas a "¿viste más sitios?" frente a veces que se pregunta.
- Usuarios que vuelven en la semana.
- Calles con datos de menos de 1 h en horas punta.

## 7. Ideas aplazadas o descartadas

| Idea | Decisión | Motivo |
|---|---|---|
| Pagar al gorrilla directamente | **Aplazada (fase 4)** | Sería una relación laboral (contrato o alta de autónomo) y no hay financiación. Se hará a través de una entidad (asociación de vecinos, entidad social o ayuntamiento), pagando por fiabilidad y no por número de recuentos, y con la condición de no cobrar propina. Requiere asesoría legal |
| Colaborar con aparcacoches informales tal cual | **Descartada** | Conflicto de interés (propinas en su tramo) y actividad perseguida en Sevilla (pendiente de confirmar la ordenanza) |
| Reservar o vender plazas | **Descartada** | Vía pública; hay precedentes de apps paradas por ello |
| Detección automática de salida (geovalla, Bluetooth del coche) | **Aplazada** | Una web lo hace mal; necesita app nativa |
| Preguntar "¿buscaste antes en otra calle?" | **Aplazada** | Segunda pregunta que cansa; se valora tras medir la primera |
| Mostrar "en tiempo real" o cifras exactas sin recuento | **Descartada** | Promete más de lo que el dato puede cumplir |

## 8. Cámara (fase 5): requisitos ya conocidos

- Grabar la vía pública y las matrículas afecta a la protección de datos (RGPD/AEPD) y requiere permiso municipal.
- Preferible procesar en el dispositivo y enviar solo "hay N huecos", nunca imágenes.
- Llega como un evento más con `fuente: camara`. El resto del modelo no cambia.

## 9. Cambios técnicos previstos (fase 1)

- **Servidor:** colección de eventos; cálculo de niveles por calle; endpoint **público** que devuelva solo nombre, posición, estado y frase de cada calle, **sin** el array `coches` ni datos de usuarios. Al abrir datos sin login, va en un commit propio y con tests.
- **Cliente:** quitar Bootstrap y `react-bootstrap`; tokens CSS únicos; `/` público; login como panel tras una acción; barra inferior móvil; corregir el cálculo de plazas libres de `CallesList.jsx`.
- **Datos:** seed de demo separado de los datos reales del barrio.

## Preguntas abiertas

- ¿En qué barrio y en qué calles concretas empieza el piloto?
- ¿Cuánto tiempo se conserva el historial de eventos, y se anonimizan los antiguos?
- ¿Cuál es el nombre definitivo del gancho de portada?
