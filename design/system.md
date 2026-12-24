# El Gorrilla — sistema de diseño

Sincronizado desde el código. Solo valores que existen en las fuentes. Rutas relativas a la raíz del repositorio.

Fuentes: `client/src/styles/tokens.css` (tokens), `client/src/styles/shell.css` (estructura), `client/src/styles/formulario.css` (botones y campos), `client/src/styles/mapa-publico.css` (mapa y hoja), `client/src/index.css` (base), `client/src/components/iconos.jsx` y `client/src/components/mapa-publico/SimboloEstado.jsx` (iconos y símbolos).

El tema se elige con `[data-theme='light']` o `[data-theme='dark']`.

## Paleta base

No se usa en componentes; solo define los tokens semánticos. Fuente: `client/src/styles/tokens.css`.

| Token | Valor |
| --- | --- |
| `--paleta-terracota` | `#e07b53` |
| `--paleta-terracota-calida` | `#d4956a` |
| `--paleta-terracota-fuerte` | `#b5532f` |
| `--paleta-crema` | `#faf8f5` |
| `--paleta-crema-oscura` | `#f0ebe4` |
| `--paleta-tinta` | `#1a1a2e` |
| `--paleta-tinta-clara` | `#4a4a5e` |
| `--paleta-tinta-apagada` | `#8b8b9e` |
| `--paleta-blanco` | `#ffffff` |
| `--paleta-arena` | `#e8e4df` |

## Colores semánticos, tema claro

Fuente: `client/src/styles/tokens.css`.

| Token | Valor | Uso |
| --- | --- | --- |
| `--color-fondo` | `var(--paleta-crema)` | Fondo de página y barra superior |
| `--color-superficie` | `var(--paleta-blanco)` | Hoja, menú, barra de pestañas |
| `--color-superficie-hundida` | `var(--paleta-crema-oscura)` | Fondo del mapa, hover, pregunta |
| `--color-tarjeta` | `var(--paleta-blanco)` | Tarjetas |
| `--color-texto` | `var(--paleta-tinta)` | Texto principal |
| `--color-texto-secundario` | `var(--paleta-tinta-clara)` | Texto secundario |
| `--color-borde` | `var(--paleta-arena)` | Separadores |
| `--color-borde-fuerte` | `var(--paleta-tinta-apagada)` | Borde de controles |
| `--color-accion` | `var(--paleta-terracota-fuerte)` | Acción principal, marca |
| `--color-accion-texto` | `#ffffff` | Texto sobre la acción |
| `--color-accion-hover` | `var(--paleta-tinta)` | Hover de la acción |
| `--color-enlace` | `var(--paleta-terracota-fuerte)` | Enlaces |
| `--color-foco` | `var(--paleta-tinta)` | Contorno de foco |
| `--color-velo` | `rgba(26, 26, 46, 0.5)` | Velo de diálogos |
| `--color-pestana-activa` | `var(--paleta-terracota-fuerte)` | Pestaña activa |
| `--color-seleccion-texto` | `#ffffff` | Texto sobre selección |
| `--color-campo-fondo` | `var(--paleta-blanco)` | Fondo de campos |
| `--color-placeholder` | `var(--paleta-tinta-clara)` | Texto de ejemplo |
| `--estado-libre` | `#2f7d4f` | Más probable |
| `--estado-pocas` | `#8a5a00` | Posible |
| `--estado-completo` | `#b42318` | Difícil |
| `--estado-sin-datos` | `var(--paleta-tinta-clara)` | Sin datos |

## Colores semánticos, tema oscuro

Fuente: `client/src/styles/tokens.css`.

| Token | Valor |
| --- | --- |
| `--color-fondo` | `var(--paleta-tinta)` |
| `--color-superficie` | `var(--paleta-tinta)` |
| `--color-superficie-hundida` | `rgba(250, 248, 245, 0.06)` |
| `--color-tarjeta` | `rgba(250, 248, 245, 0.06)` |
| `--color-texto` | `var(--paleta-crema)` |
| `--color-texto-secundario` | `var(--paleta-crema-oscura)` |
| `--color-borde` | `rgba(250, 248, 245, 0.14)` |
| `--color-borde-fuerte` | `rgba(250, 248, 245, 0.45)` |
| `--color-accion` | `var(--paleta-terracota)` |
| `--color-accion-texto` | `var(--paleta-tinta)` |
| `--color-accion-hover` | `var(--paleta-terracota-calida)` |
| `--color-enlace` | `var(--paleta-terracota)` |
| `--color-foco` | `var(--paleta-terracota)` |
| `--color-velo` | `rgba(26, 26, 46, 0.72)` |
| `--color-pestana-activa` | `var(--paleta-terracota)` |
| `--color-seleccion-texto` | `var(--paleta-tinta)` |
| `--color-campo-fondo` | `var(--paleta-tinta)` |
| `--color-placeholder` | `var(--paleta-tinta-apagada)` |
| `--estado-libre` | `#6fcf97` |
| `--estado-pocas` | `#f0c060` |
| `--estado-completo` | `#f08a80` |
| `--estado-sin-datos` | `#a0a0b2` |

## Tipografía

Sin fuentes remotas. Fuente de los tokens: `client/src/styles/tokens.css`.

| Token | Valor |
| --- | --- |
| `--fuente-titulos` | `Georgia, 'Times New Roman', serif` |
| `--fuente-texto` | `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif` |

| Rol | Valor | Fuente |
| --- | --- | --- |
| Cuerpo | interlineado 1.5 | `client/src/index.css` |
| Marca | títulos, 1.2rem, 700 | `client/src/styles/shell.css` |
| Título de la hoja (h2) | títulos, 700 `clamp(1.3rem, 5vw, 1.65rem)/1.2` | `client/src/styles/mapa-publico.css` |
| Título de formulario | títulos, 1.5rem | `client/src/styles/formulario.css` |
| Pestaña | 0.8rem, 600 (activa 800) | `client/src/styles/shell.css` |
| Leyenda | 0.8rem | `client/src/styles/mapa-publico.css` |

## Espaciado

Múltiplos de 4px. Fuente: `client/src/styles/tokens.css`.

| Token | Valor |
| --- | --- |
| `--espacio-1` | `4px` |
| `--espacio-2` | `8px` |
| `--espacio-3` | `12px` |
| `--espacio-4` | `16px` |
| `--espacio-5` | `20px` |
| `--espacio-6` | `24px` |
| `--espacio-8` | `32px` |
| `--espacio-10` | `40px` |
| `--espacio-12` | `48px` |

## Medidas de estructura

| Token | Valor | Fuente |
| --- | --- | --- |
| `--objetivo-minimo` | `44px` | `client/src/styles/tokens.css` |
| `--altura-barra-superior` | `56px` | `client/src/styles/shell.css` |
| `--altura-barra-pestanas` | `64px` | `client/src/styles/shell.css` |

## Radios

Fuente: `client/src/styles/tokens.css`.

| Token | Valor |
| --- | --- |
| `--radio-sm` | `8px` |
| `--radio-md` | `16px` |
| `--radio-lg` | `24px` |
| `--radio-xl` | `32px` |
| `--radio-pildora` | `999px` |

## Sombras

Fuente: `client/src/styles/tokens.css`. No cambian con el tema.

| Token | Valor |
| --- | --- |
| `--sombra-sm` | `0 2px 8px rgba(26, 26, 46, 0.06)` |
| `--sombra-md` | `0 8px 24px rgba(26, 26, 46, 0.08)` |
| `--sombra-lg` | `0 16px 48px rgba(26, 26, 46, 0.12)` |

## Movimiento

| Token | Valor | Fuente |
| --- | --- | --- |
| `--transicion-rapida` | `0.2s ease` | `client/src/styles/tokens.css` |

Lo usan `.boton` (fondo y color, `client/src/styles/formulario.css`) y `.segmento` (`client/src/styles/shell.css`). Con `prefers-reduced-motion: reduce` la transición se quita (`client/src/styles/shell.css`). No hay valores de escalonado.

## Reglas de componentes

### Botones (`client/src/styles/formulario.css`)

- `.boton`: alto mínimo `--objetivo-minimo`, relleno `--espacio-2 --espacio-5`, radio `--radio-sm`, peso 600, hueco `--espacio-2`, borde de 1px transparente.
- `.boton-primario`: fondo `--color-accion`, texto `--color-accion-texto`; hover `--color-accion-hover`; deshabilitado, opacidad 0.7.
- `.boton-secundario`: fondo `--color-superficie`, borde `--color-borde-fuerte`; hover `--color-superficie-hundida`.
- `.boton-texto`: sin fondo, `--color-enlace`, subrayado con separación de 3px.
- `.boton-ancho`: ancho completo.

### Icono como botón (`client/src/styles/shell.css`)

`.boton-icono`: 44×44, circular, sin borde; hover `--color-superficie-hundida`. Necesita nombre accesible.

### Barra de pestañas (`client/src/styles/shell.css`)

`.pestana`: alto 64px, icono sobre texto, 0.8rem 600, `--color-texto-secundario`. Activa (`aria-current="page"`): `--color-pestana-activa`, peso 800 y marca superior de 36×3px. Pestañas: Mapa, Mis coches, Perfil. Desde 48rem pasan a la barra superior. Al entrar o crear cuenta se marca la que se había pulsado.

### Barra superior (`client/src/styles/shell.css`)

`.barra-superior`: alto 56px, `--color-fondo`, borde inferior `--color-borde`. `.marca`: logo de 28px y nombre.

### Hoja del mapa (`client/src/styles/mapa-publico.css`)

`.hoja-mapa` (móvil, menos de 48rem): `--color-superficie`, borde `--color-borde`, radio `--radio-lg` arriba. Se arrastra entre tres paradas desde `.hoja-mapa-asa`, tirador de 40×5px en `--color-borde-fuerte` con 44px de alto. Desde 48rem la sustituye un panel lateral de 380px (320px por debajo de 64rem). El rótulo de azulejo de la ficha es crema también en el tema oscuro.

### Campos (`client/src/styles/formulario.css`)

Alto mínimo 44px, `--color-campo-fondo`, borde `--color-borde-fuerte`, radio `--radio-sm`.

### Estado de aparcamiento

Nunca solo por color: siempre forma (`client/src/components/mapa-publico/SimboloEstado.jsx`, viewBox 16) y texto.

| Estado | Palabra | Color | Forma |
| --- | --- | --- | --- |
| `libre` | Más probable | `--estado-libre` | Círculo lleno |
| `pocas` | Posible | `--estado-pocas` | Triángulo lleno |
| `dificil` | Difícil | `--estado-completo` | Anillo (trazo 2) |
| `sin-datos` | Sin datos | `--estado-sin-datos` | Interrogación (trazo 2) |

### Iconos (`client/src/components/iconos.jsx`)

SVG de 24px, trazo 2, extremos redondeados, `currentColor`. Decorativos: el texto da el nombre. La marca es un cuadrado de radio 8 en viewBox 32 con fondo `--color-accion` y dibujo `--color-accion-texto`.

### Foco (`client/src/index.css`)

`:focus-visible`: contorno de 3px `--color-foco`, separación 2px.
