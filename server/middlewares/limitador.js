// Límite de usos por clave (IP o usuario) en una ventana de tiempo, en la memoria
// del proceso. Cada uso caduca `ventanaMs` después de contarse.
//
// reservar(clave) ocupa un uso antes de empezar, para que las peticiones simultáneas
// no superen el máximo, y devuelve null si no quedan. Con la reserva:
// - contar(): el uso cuenta durante la ventana
// - soltar(): lo libera si no se ha contado (después de contar() no hace nada)
function crearLimitador({ max, ventanaMs }) {
  // clave → usos vigentes; caduca es Infinity mientras la petición está en curso
  const usosPorClave = new Map();

  function quitar(clave, uso) {
    const usos = usosPorClave.get(clave);
    if (!usos?.delete(uso)) return;
    if (usos.size === 0) usosPorClave.delete(clave);
  }

  function reservar(clave) {
    const ahora = Date.now();
    for (const uso of usosPorClave.get(clave) ?? []) {
      if (ahora >= uso.caduca) {
        clearTimeout(uso.timer);
        quitar(clave, uso);
      }
    }

    const usos = usosPorClave.get(clave) ?? new Set();
    if (usos.size >= max) return null;
    const uso = { caduca: Infinity };
    usosPorClave.set(clave, usos.add(uso));

    return {
      contar() {
        uso.caduca = Date.now() + ventanaMs;
        // se borra aunque esta clave no vuelva a usarse
        uso.timer = setTimeout(quitar, ventanaMs, clave, uso).unref();
      },
      soltar() {
        if (uso.caduca === Infinity) quitar(clave, uso);
      }
    };
  }

  return { reservar };
}

module.exports = { crearLimitador };
