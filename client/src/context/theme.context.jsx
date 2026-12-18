import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  aplicarTema,
  consultaSistema,
  guardarPreferencia,
  leerPreferencia,
  normalizarPreferencia,
  resolverTema
} from '../utils/tema'

const ThemeContext = createContext(null)

// Mantiene `data-theme` y `meta theme-color` sincronizados con la preferencia (S10).
// El primer pintado lo hace el script en línea de index.html; esto toma el relevo al montar.
function ThemeWrapper({ children }) {
  const [preferencia, setPreferenciaEstado] = useState(leerPreferencia)
  const [sistemaOscuro, setSistemaOscuro] = useState(() => Boolean(consultaSistema()?.matches))

  useEffect(() => {
    const mql = consultaSistema()
    if (!mql) return undefined
    const alCambiar = (e) => setSistemaOscuro(Boolean(e.matches))
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', alCambiar)
      return () => mql.removeEventListener('change', alCambiar)
    }
    mql.addListener(alCambiar)
    return () => mql.removeListener(alCambiar)
  }, [])

  const temaEfectivo = resolverTema(preferencia, sistemaOscuro)

  useEffect(() => {
    aplicarTema(temaEfectivo)
  }, [temaEfectivo])

  const setPreferencia = useCallback((valor) => {
    const p = normalizarPreferencia(valor)
    guardarPreferencia(p)
    setPreferenciaEstado(p)
    // Aplicar ya, sin esperar al efecto, para que el cambio sea inmediato.
    aplicarTema(resolverTema(p, Boolean(consultaSistema()?.matches)))
  }, [])

  const value = useMemo(
    () => ({ preferencia, temaEfectivo, setPreferencia }),
    [preferencia, temaEfectivo, setPreferencia]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme debe usarse dentro de <ThemeWrapper>')
  return ctx
}

export { ThemeContext, ThemeWrapper, useTheme }
