// @vitest-environment node
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'vite'

// S4: cabeceras que Netlify añade a todas las respuestas de la web.
const toml = readFileSync(resolve(process.cwd(), 'netlify.toml'), 'utf8')
const bloque = toml.split(/^\[\[/m).find((texto) => /^headers\]\]\s+for = "\/\*"/.test(texto)) ?? ''
const cabeceras = Object.fromEntries(
  [...bloque.matchAll(/^\s*([\w-]+) = "([^"]*)"$/gm)].map(([, nombre, valor]) => [nombre, valor]))
const csp = Object.fromEntries(
  (cabeceras['Content-Security-Policy'] ?? '').split(';').map((directiva) => {
    const [nombre, ...valores] = directiva.trim().split(/\s+/)
    return [nombre, valores]
  }))

const huella = (codigo) => `'sha256-${createHash('sha256').update(codigo).digest('base64')}'`
const enLinea = (html) =>
  [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].filter(([, atributos]) => !/\bsrc=/.test(atributos))
    .map(([, , codigo]) => codigo)

describe('cabeceras de seguridad de netlify.toml', () => {
  it('la política limita de dónde se carga cada cosa y quién puede enmarcar la web', () => {
    expect(csp).toEqual({
      'default-src': ["'self'"],
      'script-src': ["'self'", expect.stringMatching(/^'sha256-[\w+/]{43}='$/)],
      // Leaflet y react-spinners ponen estilos desde JavaScript.
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org'],
      'connect-src': ["'self'", 'https:'],
      'object-src': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
      'frame-ancestors': ["'none'"]
    })
  })

  it('añade el resto de cabeceras y mantiene el Referer que pide OpenStreetMap', () => {
    expect(cabeceras).toMatchObject({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=()',
      'Strict-Transport-Security': 'max-age=31536000'
    })
  })

  it('conserva el build y la redirección de la SPA', () => {
    expect(toml).toMatch(/\[build\]\s+command = "npm run build"\s+publish = "build"/)
    expect(toml).toMatch(/\[\[redirects\]\]\s+from = "\/\*"\s+to = "\/index\.html"\s+status = 200/)
  })

  // Se construye de verdad: si cambia el script de tema, o Vite añade otro, el navegador lo bloquearía.
  // Si falla, copia en netlify.toml la huella que muestra el error.
  it('script-src autoriza exactamente los scripts en línea del index.html publicado', async () => {
    const { output } = await build({ envDir: false, logLevel: 'silent', build: { write: false } })
    const html = output.find(({ fileName }) => fileName === 'index.html').source
    const original = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8')
    expect(enLinea(html)).toHaveLength(1)
    expect(enLinea(html)).toEqual(enLinea(original))
    expect(csp['script-src']?.filter((valor) => valor.startsWith("'sha"))).toEqual(enLinea(html).map(huella))
    expect(html).not.toMatch(/\son\w+=/)
  }, 60_000)
})
