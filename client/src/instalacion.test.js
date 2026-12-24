import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const html = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
const recursoPublico = (ruta) => readFileSync(resolve('public', ruta.replace(/^\//, '')))

describe('Instalar El Gorrilla en la pantalla de inicio', () => {
  it('anuncia un manifiesto con la marca y abre el mapa en una ventana independiente', () => {
    const enlace = html.querySelector('link[rel="manifest"]')?.getAttribute('href')
    const manifiesto = JSON.parse(recursoPublico(enlace).toString())
    expect(manifiesto).toMatchObject({
      name: 'El Gorrilla',
      short_name: 'El Gorrilla',
      start_url: '/',
      display: 'standalone',
      theme_color: '#faf8f5',
      background_color: '#faf8f5'
    })
    for (const tamano of [192, 512]) {
      const icono = manifiesto.icons.find(({ sizes, type }) => sizes === `${tamano}x${tamano}` && type === 'image/png')
      expect(icono).toBeDefined()
      comprobarPng(icono.src, tamano)
    }
  })

  it('ofrece a iOS el nombre y un icono de inicio en modo independiente', () => {
    expect(html.documentElement.lang).toBe('es')
    expect(html.querySelector('meta[name="apple-mobile-web-app-capable"]')?.content).toBe('yes')
    expect(html.querySelector('meta[name="apple-mobile-web-app-title"]')?.content).toBe('El Gorrilla')
    const icono = html.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')
    expect(icono).toBeTruthy()
    // 180 px es el tamaño que pide iOS
    comprobarPng(icono, 180)
  })

  it('publica un favicon en formato ICO', () => {
    const ruta = html.querySelector('link[rel="icon"]')?.getAttribute('href')
    expect(ruta).toBeTruthy()
    const icono = recursoPublico(ruta)
    expect([...icono.subarray(0, 4)]).toEqual([0, 0, 1, 0])
    expect(icono.readUInt16LE(4)).toBeGreaterThan(0)
  })
})

function comprobarPng(ruta, tamano) {
  const icono = recursoPublico(ruta)
  expect(icono.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  expect(icono.subarray(12, 16).toString()).toBe('IHDR')
  expect([icono.readUInt32BE(16), icono.readUInt32BE(20)]).toEqual([tamano, tamano])
}
