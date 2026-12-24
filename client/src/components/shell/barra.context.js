import { createContext } from 'react'

// Lo que una página puede hacer con la barra superior: `hueco` es el nodo donde pintar su
// buscador (solo lo hay en el mapa del móvil) y `tapar(true)` la deja inerte cuando algo la cubre entera.
export const BarraContext = createContext({ hueco: null, tapar: () => {} })
