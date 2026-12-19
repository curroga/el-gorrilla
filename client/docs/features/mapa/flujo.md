# Mapa público y aparcamiento

- En `/` se puede consultar el mapa sin cuenta. Desliza la hoja o pulsa su
  asa para abrir la lista y buscar una calle. Un marcador y su fila abren
  la misma ficha. Cerrar el aviso de bienvenida se recuerda en el dispositivo.
- La portada carga las calles con `GET /api/calle/publico`, sin enviar
  un token. Sin token almacenado tampoco se verifica una sesión. El mapa
  no usa matrículas, propietarios, ocupación ni capacidad para mostrar
  disponibilidad. Una calle sin coordenadas sigue apareciendo en la lista.
- La lista prioriza hueco avisado, varios huecos o 1–2 vistos, histórico
  favorable/intermedio/difícil, aviso reciente de que no había sitio y
  calles sin datos. El servidor decide niveles, minutos y categoría:
  el cliente no estima plazas libres ni calcula probabilidades.
  La ficha conserva el histórico de la franja, si existe, aun con un aviso
  más reciente. Las llegadas son la muestra histórica, no plazas.
- **Aparcar aquí** abre el panel de cuenta para visitantes. Entrar o crear
  una cuenta devuelve a la ficha (`/?calle=<id>#ficha`) con el selector
  abierto. Solo entonces se leen los coches propios (`GET /api/car`).
  Elegir un coche no registra nada: **Confirmar aparcamiento** envía
  `POST /api/calle/:calleId/coches/:cocheId`. Si falla, mantiene la elección
  para reintentar; si se confirma, vuelve a leer la disponibilidad pública.
  La portada no incluye las preguntas de seguimiento ni reserva plazas.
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
