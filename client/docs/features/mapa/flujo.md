# Mapa público y aparcamiento

- En `/` se puede consultar el mapa sin cuenta. Desliza la hoja o pulsa su
  asa para abrir la lista y buscar una calle. Un marcador y su fila abren
  la misma ficha. Bajo «Más barrio, menos vueltas», la bienvenida indica:
  «Consulta avisos de aparcamiento en tu barrio». Si la cierras, el dispositivo lo recuerda.
- La portada carga las calles con `GET /api/calle/publico`, sin enviar
  un token. Sin token almacenado tampoco se verifica una sesión. El mapa
  no usa matrículas, propietarios, ocupación ni capacidad para mostrar
  disponibilidad. Una calle sin coordenadas sigue apareciendo en la lista.
- **Actualización automática.** La portada abre un `EventSource` sin
  credenciales a `GET /api/calle/publico/cambios` (misma URL base que la
  lectura pública). Cada evento `cambio` llega con `data: {}`, sin IDs ni
  datos: solo indica que hay que volver a pedir `GET /api/calle/publico`.
  También se vuelve a leer cuando la conexión se recupera tras un error,
  al volver a la pestaña y cada 60 s mientras está visible, porque los
  minutos y la caducidad de los avisos cambian con el tiempo. Los marcadores
  no se vacían durante la lectura y una ficha abierta no se vuelve a montar
  (conserva, por ejemplo, el coche elegido). Si una de estas lecturas falla,
  se mantienen los últimos marcadores sin mostrar error. Un aviso en vivo nunca
  cancela la lectura en curso: todos los que llegan mientras tanto (por muchos
  que sean) se juntan en una sola lectura más, que empieza cuando termina la
  actual, con éxito o con error. Así el mapa siempre acaba mostrando datos
  leídos después del último aviso, aunque haya ráfagas de cambios y lecturas
  lentas. Los refrescos que hace el usuario (Reintentar, tras aparcar o salir)
  siguen sustituyendo a la lectura en curso y muestran su error aunque lleguen
  avisos en vivo mientras esperan. Cualquier fallo de la conexión (servidor
  caído o inalcanzable, un 429 por exceso de conexiones o una respuesta que no
  es de eventos) la cierra: el mapa abre otra tras 5 s y, si vuelve a fallar,
  dobla la espera hasta 60 s. Cada espera varía al azar hasta un 20 % para que
  los clientes no vuelvan todos a la vez. No se deja reintentar al navegador,
  que sin servidor lo haría cada 3-5 s sin límite. Una apertura con éxito
  vuelve a la espera de 5 s y provoca una relectura. Estas lecturas no
  reactivan las comprobaciones privadas de salida. Sin `EventSource` en el
  navegador el mapa funciona igual, con la relectura al volver a la pestaña
  y cada minuto. Al salir del mapa se cierran la conexión, los temporizadores
  y la lectura en curso, y no se empieza ninguna lectura pendiente.
- La lista prioriza hueco avisado, varios huecos o 1–2 vistos, histórico
  favorable/intermedio/difícil, aviso reciente de que no había sitio y
  calles sin datos. El servidor decide niveles, minutos y categoría:
  el cliente no estima plazas libres ni calcula probabilidades.
  En la ficha, la edad del aviso solo aparece en el resumen: «ahora mismo»
  cuando el servidor indica 0 minutos, y «hace N min» en los demás avisos.
  La ficha identifica la fuente y conserva el histórico de la franja, si
  existe. Un aviso no garantiza que quede sitio; las llegadas son la muestra
  histórica, no plazas.
- **Aparcar aquí** abre el panel de cuenta para visitantes. Entrar o crear
  una cuenta devuelve a la ficha (`/?calle=<id>#ficha`) con el selector
  abierto. El selector solo lista los coches propios (`GET /api/car`).
  Elegir un coche no registra nada: **Confirmar aparcamiento** envía
  `POST /api/calle/:calleId/coches/:cocheId`. Si falla, mantiene la elección
  para reintentar; si se confirma, vuelve a leer la disponibilidad pública.
  La portada no reserva plazas ni exige responder ninguna pregunta para aparcar.
- Tras confirmar, **¿Viste más sitios libres en [calle]?** muestra **Ninguno**,
  **1 o 2**, **Varios** y **Ahora no**. La respuesta de aparcamiento trae
  `X-Preguntar-Huecos`: con `no` la pregunta no aparece y no consume la cuota
  local; con `si` el servidor, que conoce la edad exacta de los avisos, prevalece
  sobre los minutos redondeados de la lectura pública, pero no salta la cuota
  diaria. Solo si falta la cabecera o trae otro valor (por ejemplo `SI`)
  se estima en el cliente: no aparece si el aviso público que ya existía al
  pulsar Confirmar tenía menos de 10 minutos, contando el tiempo transcurrido
  desde que se recibió ese dato. Se muestra como máximo una vez
  por día local, por cuenta y dispositivo, incluso si se cierra sin responder.
  Si el almacenamiento no está disponible, se omite la pregunta. Al enviar
  con éxito: **Gracias, tus vecinos lo verán en los próximos minutos**.
- La ficha de nivel 1/1b muestra **¿Fuiste?** con **Había sitio** y
  **No había sitio**. Para visitantes, el panel de cuenta conserva la calle y
  la opción elegida; se puede confirmar al volver si la calle sigue en nivel
  1/1b. Estas tres
  clases de respuestas (`huecos_vistos` con una de sus tres opciones,
  `habia_sitio` y `no_habia_sitio`) usan el `POST /api/calle/:calleId/eventos`
  autenticado. Un rechazo no registra ni da las gracias: se muestra el error
  y se puede reintentar sin repetir el aparcamiento.
- Tras responder **¿Fuiste?**, la ficha mantiene **Respuesta registrada.**
  mientras la lectura pública traiga el mismo aviso reciente, aunque sus minutos
  aumenten al envejecer. Cada aviso se identifica por su nivel, tipo y valor y
  por su momento estimado (hora de recepción menos sus minutos); dos lecturas
  son el mismo aviso si esos momentos difieren 2 minutos o menos, por el
  redondeo. Si un refresco trae otro aviso reciente para esa calle (otro tipo o
  valor, o un momento estimado a más de 2 minutos), la pregunta vuelve a poder
  responderse.
- Al abrir el mapa con sesión, se comprueban los IDs de los coches propios en
  la lista autenticada de calles (`GET /api/calle`). No se muestran coches
  ajenos. Para cada coincidencia se pregunta **¿Te vas de [calle]?** o,
  solo si el `aparcadoDesde` de la lista de coches propios supera 12 horas,
  **¿Sigues aparcado en [calle]?**. **Me voy** usa el `DELETE` de
  aparcamiento con `?soloPropietario=1` para exigir que la sesión pertenezca
  al propietario, incluso si es de administración. Tras el éxito, refresca
  el mapa; **Ahora no** y **Sigo aparcado** cierran el aviso sin cambios.
  Al notificarse un cambio de sesión
  desde otra pestaña, se descartan los avisos de salida anteriores.
  Si falla cualquiera de las dos lecturas privadas, no se muestra ningún aviso
  con una sola lectura: las dos se reintentan cuando la pestaña vuelve a estar
  visible y cada vez que el mapa se refresca tras una acción. Tras una lectura
  completa no se vuelve a consultar.
- Leaflet carga las teselas estándar de OpenStreetMap (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`)
  y muestra su atribución. Los dos temas usan la misma URL: en oscuro solo
  se filtra la capa de teselas, no los controles ni los marcadores. Estos
  conservan los colores del tema, las formas y el texto accesible.
- El servidor público de teselas se rige por la
  [política de uso de OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/).
  Solo se solicitan teselas para la vista interactiva, con la caché HTTP y el
  `Referer` normales del navegador. No se suprime el `Referer` ni se añaden
  descargas masivas, precarga de zonas o un modo sin conexión. El servicio
  público no ofrece garantía de disponibilidad.
