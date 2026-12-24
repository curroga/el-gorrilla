---
title: Cliente — estilos, tokens y temas
owner: curroga
sources:
  - src/styles/tokens.css
  - src/index.css
  - src/utils/tema.js
  - src/context/theme.context.jsx
  - index.html
  - src/components/shell/ControlTema.jsx
  - src/pages/ProfileApariencia.jsx
  - src/styles/profile.css
  - src/styles/cars.css
  - src/styles/mapa-publico.css
  - src/styles/portada.css
  - src/styles/shell.css
  - src/styles/errores.css
status: current
---

# Estilos, tokens y temas

El cliente no usa ningún framework de CSS (Bootstrap se retiró en la fase 1, S1). Todos los colores, tipografías, radios, sombras y espacios salen de **un único fichero de tokens semánticos**, `src/styles/tokens.css`, importado una vez en `src/index.js` antes de `src/index.css`. El sistema de diseño actual es [`design/system.md`](../../../design/system.md), en la raíz del repositorio; [`client/design/`](../../design/) es el anterior y queda como referencia. La decisión está en la [propuesta, §2 «Tema claro y oscuro»](../producto/propuesta.md).

## Tokens

Regla: los componentes usan **solo** tokens semánticos, nunca colores directos ni la paleta base (`--paleta-*`, que solo sirve para definir los tokens).

| Grupo | Tokens |
|---|---|
| Superficies | `--color-fondo`, `--color-superficie`, `--color-superficie-hundida`, `--color-tarjeta`, `--color-velo` |
| Texto | `--color-texto`, `--color-texto-secundario`, `--color-placeholder` |
| Bordes | `--color-borde`, `--color-borde-fuerte` |
| Acción | `--color-accion`, `--color-accion-texto`, `--color-accion-hover`, `--color-enlace`, `--color-foco`, `--color-pestana-activa`, `--color-seleccion-texto`, `--color-campo-fondo` |
| Estado de aparcamiento | `--estado-libre`, `--estado-pocas`, `--estado-completo`, `--estado-sin-datos` (nunca solo por color: siempre con texto o icono) |
| Tipografía | `--fuente-titulos` (Georgia, serif), `--fuente-texto` (sans del sistema). Sin fuentes remotas. |
| Forma | `--radio-sm/md/lg/xl`, `--radio-pildora`, `--sombra-sm/md/lg`, `--objetivo-minimo` (44px) |
| Espacio | `--espacio-1` … `--espacio-12` (múltiplos de 4px) |
| Movimiento | `--transicion-rapida` |

Los tokens de color tienen valores en `:root, [data-theme="light"]` (cálido) y en `[data-theme="dark"]`; el resto es común a los dos temas. Cada tema declara también `color-scheme` para que los controles nativos lo acompañen.

`src/index.css` es la base global: `box-sizing: border-box` (lo que antes daba el reboot de Bootstrap), fondo, texto y fuente del `body` desde los tokens, y un anillo de foco visible.

## El mapa de la portada

- **Estado con forma y color.** Cada calle se pinta con el token `--estado-*` y con un trazo distinto: continuo grueso (más probable), rayas largas (posible), doble línea fina (difícil) y puntos (sin datos). El símbolo y la frase dicen lo mismo.
- **Fondo apagado.** Un `filter` y la opacidad de `.mapa-teselas` aclaran las teselas (las oscurecen en el tema oscuro). Son las mismas imágenes de OpenStreetMap en los dos temas.
- **Rótulo de la calle.** `.azulejo` usa la paleta base y no los tokens de tema: es la única excepción a la regla de arriba, porque el rótulo es claro también de noche.
- **Marca.** La gorra (`.logo-fondo`, `.logo-gorra`) toma los colores de `--color-accion` y `--color-accion-texto`; los iconos de `public/` salen de los mismos trazos.
- **Corte de ancho.** 48rem separa la hoja y las pestañas (móvil) del panel y las secciones arriba. Está repetido en `mapa-publico.css`, `portada.css`, `shell.css` y `useEscritorio.js`: si cambia uno, cambian todos.
- **Medidas compartidas.** Los 44 px del símbolo y los 24 px del punto están también en `mapa/colocar.js`, que reparte los sitios.

## Tema claro, oscuro o automático

| Pieza | Qué hace | Código |
|---|---|---|
| Preferencia | `auto` (por defecto, sigue `prefers-color-scheme`), `light` o `dark`, guardada en `localStorage` con la clave `gorrilla-tema`. Cualquier otro valor cuenta como `auto`. | `src/utils/tema.js` |
| Sin destello | Un script en línea en el `<head>` de `index.html` lee la preferencia, resuelve `auto` con `matchMedia('(prefers-color-scheme: dark)')`, pone `<html data-theme>` y ajusta `meta theme-color` **antes** de que cargue React. Si `localStorage` o `matchMedia` fallan, cae en claro. | `index.html` |
| `ThemeWrapper` / `useTheme()` | Envuelve la app y expone `{ preferencia, temaEfectivo, setPreferencia }`. Mantiene `data-theme` y `meta theme-color` sincronizados y, en automático, sigue los cambios del sistema. | `src/context/theme.context.jsx` |
| Barra del navegador | `meta theme-color` toma el fondo del tema: `#faf8f5` (claro) o `#1a1a2e` (oscuro). | `src/utils/tema.js:COLOR_BARRA` |

En **Menú › Tema**, con o sin sesión, `ControlTema` ofrece **Auto · Claro · Oscuro**. En **Perfil › Apariencia** (`/profile/apariencia`) aparecen **Automático · Claro · Oscuro** con descripciones y vistas previas. Ambos controles llaman a `setPreferencia`; la selección se distingue también por la marca, el borde y el peso del texto. Véanse los diseños anteriores [claro](../../design/movil-primero/01-calido.html), [oscuro](../../design/movil-primero/02-oscuro.html) y [Apariencia](../../design/movil-primero/03-apariencia.html).

El script en línea duplica a propósito `resolverTema` + `aplicarTema` (tiene que ejecutarse antes que cualquier módulo). `src/utils/tema.test.js` lee `index.html`, ejecuta el script con distintas preferencias y sistemas simulados y comprueba que da lo mismo que `resolverTema`: si cambias uno, cambia el otro.

## Pruebas

- `src/utils/tema.test.js`: resolución del tema y script en línea de `index.html`.
- `src/context/theme.context.test.jsx`: preferencia por defecto, guardado, restauración al montar y seguimiento del sistema.
- `src/test/matchMedia.js`: simula `prefers-color-scheme` con cambios.
- `src/test/setup.js` pone un `localStorage` en memoria cuando el runtime no ofrece uno usable (Node 25+ tapa el de jsdom con un `localStorage` global vacío si no se arranca con `--localstorage-file`).

- `src/pages/Profile.test.jsx`: selección desde Perfil, sincronización con el menú y la barra del navegador, persistencia y acceso con sesión.
- `src/styles/tokens.contrast.test.js` comprueba el contraste AA de los pares de texto leyendo `tokens.css`; cualquier token nuevo de texto debe añadirse a sus pares.

## Pantallas migradas

Perfil, Mis coches y las páginas de error (`/error` y rutas desconocidas) heredan el tema del documento sin un envoltorio que fuerce el claro. Las tarjetas y formularios nuevos usan los tokens semánticos y los iconos SVG de `src/components/iconos.jsx`.
