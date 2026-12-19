import { useId } from 'react'

function Miniatura({ tema, clipPath }) {
  return (
    <g data-theme={tema} clipPath={clipPath}>
      <rect x=".5" y=".5" width="47" height="79" rx="9" fill="var(--color-fondo)" stroke="var(--color-borde-fuerte)" />
      <rect x="6" y="8" width="22" height="5" rx="2.5" fill="var(--color-texto)" />
      <rect x="6" y="20" width="36" height="22" rx="4" fill="var(--color-superficie-hundida)" />
      <rect x="6" y="48" width="30" height="3.5" rx="1.75" fill="var(--color-texto-secundario)" />
      <rect x="6" y="55" width="22" height="3.5" rx="1.75" fill="var(--color-borde-fuerte)" />
      <rect x="6" y="64" width="36" height="9" rx="3" fill="var(--color-accion)" />
    </g>
  )
}

// Miniaturas decorativas del marco de Apariencia; auto combina ambos temas.
export default function VistaTema({ valor }) {
  const recorte = useId()
  return (
    <svg className="apariencia-miniatura" width="48" height="80" viewBox="0 0 48 80" aria-hidden="true" focusable="false">
      <Miniatura tema={valor === 'dark' ? 'dark' : 'light'} />
      {valor === 'auto' && (
        <>
          <defs><clipPath id={recorte}><path d="M48 0v80H0Z" /></clipPath></defs>
          <Miniatura tema="dark" clipPath={`url(#${recorte})`} />
        </>
      )}
    </svg>
  )
}
