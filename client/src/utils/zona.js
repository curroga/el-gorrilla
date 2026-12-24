// El sitio que cubre la app es optativo y se fija al compilar (VITE_ZONA, por ejemplo «Utrera»).
// Sin él los textos no nombran ninguno: mejor callar que decir una zona equivocada.
export function conZona(texto, preposicion, sinZona = texto) {
  const zona = (import.meta.env.VITE_ZONA ?? '').trim()
  return zona ? `${texto} ${preposicion} ${zona}` : sinZona
}
