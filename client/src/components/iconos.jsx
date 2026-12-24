// Iconos SVG de la interfaz (S1: SVG en vez de emojis). Trazos de design/movil-primero/*.html.
// Son decorativos: el texto de al lado da el nombre accesible.

function Icono({ tamano = 24, grosor = 2, children, className }) {
  return (
    <svg
      className={className}
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={grosor}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export const IconoMapa = (p) => (
  <Icono {...p}>
    <path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" />
    <path d="M9 4v14M15 6v14" />
  </Icono>
)

export const IconoCoche = (p) => (
  <Icono {...p}>
    <path d="M5 11l1.6-4.4A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.4L19 11" />
    <rect x="3" y="11" width="18" height="6" rx="2" />
    <path d="M6 17v2M18 17v2" />
  </Icono>
)

export const IconoPerfil = (p) => (
  <Icono {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
  </Icono>
)

export const IconoMenu = (p) => (
  <Icono {...p}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Icono>
)

export const IconoEntrar = (p) => (
  <Icono {...p}>
    <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
    <path d="M10 8l4 4-4 4M14 12H4" />
  </Icono>
)

export const IconoSalir = (p) => (
  <Icono {...p}>
    <path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4" />
    <path d="M16 8l4 4-4 4M20 12H10" />
  </Icono>
)

export const IconoCrearCuenta = (p) => (
  <Icono {...p}>
    <circle cx="10" cy="8" r="4" />
    <path d="M3 21c1.3-3.6 3.9-5.5 7-5.5 1.3 0 2.5.3 3.6 1M18 14v6M15 17h6" />
  </Icono>
)

export const IconoCalles = (p) => (
  <Icono {...p}>
    <path d="M4 20 9 4M20 20 15 4M12 6v2M12 11v2M12 16v2" />
  </Icono>
)

export const IconoCheck = (p) => (
  <Icono grosor={3.2} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icono>
)

export const IconoAlerta = (p) => (
  <Icono {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.5v.01" />
  </Icono>
)

export const IconoDispositivo = (p) => (
  <Icono {...p}>
    <rect x="7" y="3" width="10" height="18" rx="2" />
    <path d="M11 17.5h2" />
  </Icono>
)

export const IconoApariencia = (p) => (
  <Icono {...p}>
    <circle cx="12" cy="12" r="8" />
    <path d="M12 4v16" />
  </Icono>
)

export const IconoFavorito = (p) => (
  <Icono {...p}>
    <path d="M18 21l-6-4-6 4V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2Z" />
  </Icono>
)

export const IconoVolver = (p) => (
  <Icono {...p}>
    <path d="m15 5-7 7 7 7" />
  </Icono>
)

export const IconoMas = (p) => (
  <Icono {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icono>
)

export const IconoMenos = (p) => (
  <Icono {...p}>
    <path d="M5 12h14" />
  </Icono>
)

export const IconoUbicacion = (p) => (
  <Icono {...p}>
    <circle cx="12" cy="12" r="6" />
    <circle cx="12" cy="12" r="1.5" />
    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
  </Icono>
)

export const IconoLlegar = (p) => (
  <Icono {...p}>
    <path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.500Z" />
  </Icono>
)

export const IconoCerrar = (p) => (
  <Icono {...p}>
    <path d="m6 6 12 12M18 6 6 18" />
  </Icono>
)

// Marca: la gorra del gorrilla; colores desde los tokens (ver .logo-* en styles/shell.css).
// Los iconos de public/ (favicon e iconos de la app instalada) salen de estos mismos trazos.
export function Logo({ tamano = 28 }) {
  return (
    <svg className="logo" width={tamano} height={tamano} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect className="logo-fondo" width="32" height="32" rx="8" />
      <path
        className="logo-letra"
        d="M4.500 19.200C4.500 12.200 8.600 8 14 8S23 12 23 18.400C17 17.500 10.500 17.700 4.500 19.200Z"
      />
      <path
        className="logo-letra"
        d="M4.500 21.300C12 19.300 19.500 19.300 25 20.700C27.600 21.400 29 22.800 29 24.300C29 25.200 28.200 25.500 27.300 25.200C20.500 22.900 12 22.700 6 23.800C5 24 4.500 23.300 4.500 22.300Z"
      />
    </svg>
  )
}
