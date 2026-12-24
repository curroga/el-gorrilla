# Mapa público y aparcamiento

La portada `/` se consulta sin cuenta. Enseña cada calle pintada según lo fácil que
es encontrar sitio, una lista ordenada y la ficha de la calle elegida. Es el diseño
`design/mapa-principal/04-calles-con-azulejo.html`; los colores y medidas están en
[`design/system.md`](../../../../design/system.md) y las piezas, en
[componentes](../../architecture/components.md#portada).

## Qué se ve

| Estado | Trazo | Símbolo | Palabra |
|---|---|---|---|
| `libre` | línea gruesa continua | círculo lleno | Más probable |
| `pocas` | rayas largas | triángulo | Posible |
| `dificil` | doble línea fina | anillo | Difícil |
| `sin-datos` | puntos tenues | interrogación | Sin datos |

- **Calles.** Se pintan a lo largo de su [trazado](../calles/flows.md#dibujar-el-trazado-admin).
  Sin trazado se ven como un símbolo en su posición, y sin nada de eso siguen en la
  lista. Se puede tocar la calle entera, hasta a 22 px de la línea; arrastrar el mapa no
  elige ninguna. Un pequeño corte separa las que se cruzan.
- **Nombres.** Lo llevan las tres mejores y la elegida; al acercar aparecen más. No se
  pisan entre sí ni con los controles. En el móvil la elegida no lo lleva, porque ya está
  en su ficha.
- **Calle elegida.** Se resalta, las demás se atenúan y el mapa la centra en la parte que
  no tapan la hoja o el panel. Un refresco nunca mueve el mapa.
- **Zoom.** Con los botones o con dos dedos. La rueda del ratón solo acerca con el panel
  lateral, donde la página no se desplaza.

## Móvil y escritorio

- **Móvil.** El mapa llena la pantalla bajo una barra flotante con la marca, el buscador,
  «Entrar» y el menú. La hoja de abajo se arrastra entre cuatro paradas: recogida (una franja con la mejor calle, para ver más mapa), pequeña («Lo mejor
  ahora» y las tres mejores), mediana, y completa (buscador, leyenda y todas las calles).
  Si el contenido es corto hay menos paradas. Su asa es también un botón: Intro pasa a la
  siguiente parada y ↑ y ↓ suben y bajan.
- **Móvil apaisado.** Con poco alto la ficha se abre al menos hasta «Aparcar aquí» y «Cómo
  llegar», que van junto al estado, aunque quede poco mapa. Lo demás se lee desplazando o con la hoja completa.
- **Desde 48rem de ancho.** Un panel de 380 px (320 px en tabletas) reúne buscador,
  leyenda y lista, y se convierte en la ficha. Las secciones pasan a la barra superior y
  no hay pestañas abajo.
- Escape cierra la ficha, o la hoja completa. Al cerrar, el foco vuelve a la fila o al
  símbolo que la abrió y la lista queda donde estaba.
- La bienvenida «Más barrio, menos vueltas» flota sobre el mapa. Si la cierras, el
  dispositivo lo recuerda.
- El sitio solo se nombra («Buscar calle en Utrera») si se compila con
  [`VITE_ZONA`](../../operations/config.md#vite_zona).

## Orden y frases

La lista prioriza hueco avisado, varios huecos o 1–2 vistos, histórico
favorable/intermedio/difícil, aviso reciente de que no había sitio y calles sin datos.
Con la ubicación, a igual posibilidad van antes las más cercanas. El servidor decide
niveles, minutos y categoría: el cliente no estima plazas libres ni calcula
probabilidades. El mapa no usa matrículas, propietarios, ocupación ni capacidad.

## Ficha

De arriba abajo: el nombre de la calle como un rótulo cerámico, la frase de estado (con la
distancia si se conoce), **Aparcar aquí** y **Cómo llegar**, «De dónde sale el dato» y, solo
con un aviso reciente, «¿Había sitio?».

- La edad del aviso solo aparece en la frase: «ahora mismo» con 0 minutos y «hace N min»
  en los demás. «De dónde sale el dato» dice la fuente y el histórico de la franja, si
  existe. Un aviso no garantiza que quede sitio; las llegadas son la muestra histórica, no
  plazas.
- **Cómo llegar** es un enlace a Google Maps con la calle como destino. Se abre en otra
  pestaña y solo al pulsarlo.

## Mi ubicación

- El permiso se pide solo al pulsar el botón, y se hace una lectura por pulsación, sin
  seguimiento. Con ella aparece tu punto y cada calle dice «a 150 m»; sin ella no se
  muestra ninguna distancia.
- La posición vive en memoria: no se envía a la API, ni se guarda, ni va a la dirección. El
  mapa sí se mueve hasta ella y pide a OpenStreetMap las teselas de esa zona, como al
  arrastrarlo a mano.
- Si no hay ninguna calle a menos de 5 km, el mapa no se mueve y lo dice. Un permiso
  denegado o un fallo se explican con un mensaje ([textos](../../operations/errors.md)).
- Si el navegador no contesta en 15 s (por ejemplo, porque se cerró la pregunta del permiso) se
  puede volver a pulsar. Solo cuenta la respuesta a la última petición.

## Actualización automática

La portada carga las calles con `GET /api/calle/publico`, sin enviar un token. Sin token
almacenado tampoco se verifica una sesión.

La portada abre un `EventSource` sin
credenciales a `GET /api/calle/publico/cambios` (misma URL base que la
lectura pública). Cada evento `cambio` llega con `data: {}`, sin IDs ni
datos: solo indica que hay que volver a pedir `GET /api/calle/publico`.
También se vuelve a leer cuando la conexión se recupera tras un error,
al volver a la pestaña y cada 60 s mientras está visible, porque los
minutos y la caducidad de los avisos cambian con el tiempo. Las calles
no se vacían durante la lectura y una ficha abierta no se vuelve a montar
(conserva, por ejemplo, el coche elegido). Si una de estas lecturas falla,
se mantienen las últimas calles y se avisa de su edad ([sin conexión](#sin-conexión)).

Un aviso en vivo nunca
cancela la lectura en curso: todos los que llegan mientras tanto (por muchos
que sean) se juntan en una sola lectura más, que empieza cuando termina la
actual, con éxito o con error. Así el mapa siempre acaba mostrando datos
leídos después del último aviso, aunque haya ráfagas de cambios y lecturas
lentas. Los refrescos que hace el usuario (Reintentar, tras aparcar o salir)
siguen sustituyendo a la lectura en curso y muestran su error aunque lleguen
avisos en vivo mientras esperan.

Cualquier fallo de la conexión (servidor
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

## Sin conexión

- Si se pierde el refresco, aparece «Sin conexión · datos de hace 14 min» con
  **Reintentar**. Un solo fallo del canal en vivo no basta: puede ser un reinicio del
  servidor, que se arregla en el primer reintento. Al segundo, o si el navegador se queda sin
  red, se hace una lectura: el mensaje sale solo si falla o si no termina en 8 s. Así un 429 del
  canal o un proxy que corta los eventos no parecen un corte.
- La edad de los avisos sigue contando con el reloj del dispositivo. A los 15 minutos
  (`VENTANA_AVISOS_MIN`, igual que en el servidor) un aviso deja de valer: la calle vuelve a
  su histórico o a «sin datos», la lista se reordena y la ficha dice «El aviso de un vecino
  ya ha caducado».
- El mensaje se va solo cuando una lectura sale bien. No hay modo sin conexión: sin una
  primera lectura no hay calles que enseñar.

## Aparcar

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

## ¿Había sitio?

- Con un aviso reciente, la ficha pregunta **¿Había sitio?** con **Sí, había** y
  **No había**. Para visitantes, el panel de cuenta conserva la calle y la opción
  elegida; se puede confirmar al volver si el aviso sigue vigente.
- Estas respuestas (`habia_sitio`, `no_habia_sitio`) y la de aparcar (`huecos_vistos` con
  una de sus tres opciones) usan el `POST /api/calle/:calleId/eventos` autenticado. Un
  rechazo no registra ni da las gracias: se muestra el error y se puede reintentar sin
  repetir el aparcamiento.
- Tras responder **¿Había sitio?**, la ficha mantiene **Respuesta registrada.**
  mientras la lectura pública traiga el mismo aviso reciente, aunque sus minutos
  aumenten al envejecer. Cada aviso se identifica por su nivel, tipo y valor y
  por su momento estimado (hora de recepción menos sus minutos); dos lecturas
  son el mismo aviso si esos momentos difieren 2 minutos o menos, por el
  redondeo. Si un refresco trae otro aviso reciente para esa calle (otro tipo o
  valor, o un momento estimado a más de 2 minutos), la pregunta vuelve a poder
  responderse.

## Irse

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
- Con varios coches aparcados se pregunta por ellos de uno en uno.

## Teselas

La portada carga las teselas estándar de OpenStreetMap
(`https://tile.openstreetmap.org/{z}/{x}/{y}.png`, hasta el zoom 19) y muestra siempre
«© OpenStreetMap». Los dos temas usan la misma dirección: un filtro aclara u oscurece solo
la capa de teselas, para que destaquen las calles pintadas.

El servidor público de teselas se rige por la
[política de uso de OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/).
Solo se solicitan teselas para la vista interactiva, con la caché HTTP y el
`Referer` normales del navegador. No se suprime el `Referer` ni se añaden
descargas masivas, precarga de zonas o un modo sin conexión. El servicio
público no ofrece garantía de disponibilidad.
