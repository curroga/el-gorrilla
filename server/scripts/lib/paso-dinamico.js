// Selector puro de cada paso del simulador dinámico: con el mismo generador y
// el mismo estado elige siempre la misma acción. No toca la base.
const { generador } = require("./escenario-demo");

const porId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// calles: [{ id, numAparcamientos, coches: [idCoche] }] de la zona
// coches: [{ id }] que pueden actuar (los de los vecinos del simulador)
// recientes: Set de ids de coches que actuaron hace menos de 10 min
// Devuelve { tipo: "aparcar" | "salir", coche, calle } o null si nadie puede actuar.
function elegirPaso(azar, { calles, coches, recientes }) {
  // orden fijo por id: el orden en que lleguen de la base no cambia la elección
  const ordenCalles = [...calles].sort(porId);
  const calleDe = new Map();
  for (const calle of ordenCalles) for (const id of calle.coches) calleDe.set(id, calle.id);
  // nunca se supera numAparcamientos con coches de la app
  const conSitio = ordenCalles.filter(c => c.coches.length < c.numAparcamientos);

  // un coche aparcado puede salir; uno sin aparcar, aparcar si queda alguna calle con sitio
  const candidatos = [...coches].sort(porId).filter(c => calleDe.has(c.id) || conSitio.length > 0);
  // un coche que acaba de actuar solo repite si no hay otro candidato
  const descansados = candidatos.filter(c => !recientes.has(c.id));
  const grupo = descansados.length ? descansados : candidatos;
  if (!grupo.length) return null;

  // elegir el coche al azar equilibra solo aparcados y libres: aparca con
  // probabilidad igual a la proporción de coches sin aparcar
  const coche = grupo[Math.floor(azar() * grupo.length)];
  if (calleDe.has(coche.id)) return { tipo: "salir", coche: coche.id, calle: calleDe.get(coche.id) };
  return { tipo: "aparcar", coche: coche.id, calle: conSitio[Math.floor(azar() * conSitio.length)].id };
}

module.exports = { elegirPaso, generador };
