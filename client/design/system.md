# El Gorrilla — Design system

Synced from `src/styles/profile.css` (the only file in the client that declares CSS custom properties).
Other stylesheets (`calles.css`, `cars.css`, `navbar.css`, `Home.css`, `addCalles.css`) use hard-coded colors and are not part of the system.

## Colors

| Token | Value | Usage | Source |
| --- | --- | --- | --- |
| `--profile-primary` | `#667eea` | Primary gradient start (being retired) | `src/styles/profile.css` |
| `--profile-primary-dark` | `#5a67d8` | Primary hover (being retired) | `src/styles/profile.css` |
| `--profile-secondary` | `#764ba2` | Gradient end (being retired) | `src/styles/profile.css` |
| `--profile-accent` | `#e07b53` | Terracotta accent; decoration and text on dark surfaces only (2.78:1 on cream) | `src/styles/profile.css` |
| `--profile-accent-warm` | `#d4956a` | Warm accent, highlights on dark | `src/styles/profile.css` |
| `--profile-cream` | `#faf8f5` | Page background | `src/styles/profile.css` |
| `--profile-cream-dark` | `#f0ebe4` | Sunken surfaces, hover rows | `src/styles/profile.css` |
| `--profile-ink` | `#1a1a2e` | Main text, dark surfaces | `src/styles/profile.css` |
| `--profile-ink-light` | `#4a4a5e` | Secondary text (8.1:1 on cream) | `src/styles/profile.css` |
| `--profile-ink-muted` | `#8b8b9e` | Placeholders, decorative only (3.15:1 on cream; not for body text) | `src/styles/profile.css` |
| `--profile-surface` | `#ffffff` | Cards, inputs | `src/styles/profile.css` |
| `--profile-border` | `#e8e4df` | Dividers, input borders | `src/styles/profile.css` |

### Proposed additions (not yet in the project)

Needed for accessible buttons and parking status; proposed in the redesign, not found in the sources.

| Token | Value | Usage |
| --- | --- | --- |
| `--accent-strong` | `#b5532f` | Terracotta for buttons and links on light surfaces (4.95:1 with white) |
| `--status-free` | `#2f7d4f` | "Disponible" on light (4.75:1) |
| `--status-low` | `#8a5a00` | "Pocas plazas" on light (5.59:1) |
| `--status-full` | `#b42318` | "Completo" on light (6.2:1) |
| `--status-free-on-dark` | `#6fcf97` | "Disponible" on ink |
| `--status-low-on-dark` | `#f0c060` | "Pocas plazas" on ink |
| `--status-full-on-dark` | `#f08a80` | "Completo" on ink |

## Typography

| Token | Value | Source |
| --- | --- | --- |
| `--font-display` | `'Playfair Display', Georgia, serif` | `src/styles/profile.css` |
| `--font-body` | `'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif` | `src/styles/profile.css` |

The project loads both from Google Fonts. Artboards use the fallbacks (Georgia, system sans) because they cannot load remote fonts.

## Radius

| Token | Value | Source |
| --- | --- | --- |
| `--radius-sm` | `8px` | `src/styles/profile.css` |
| `--radius-md` | `16px` | `src/styles/profile.css` |
| `--radius-lg` | `24px` | `src/styles/profile.css` |
| `--radius-xl` | `32px` | `src/styles/profile.css` |

## Shadows

| Token | Value | Source |
| --- | --- | --- |
| `--shadow-sm` | `0 2px 8px rgba(26, 26, 46, 0.06)` | `src/styles/profile.css` |
| `--shadow-md` | `0 8px 24px rgba(26, 26, 46, 0.08)` | `src/styles/profile.css` |
| `--shadow-lg` | `0 16px 48px rgba(26, 26, 46, 0.12)` | `src/styles/profile.css` |
| `--shadow-glow` | `0 0 40px rgba(102, 126, 234, 0.15)` | `src/styles/profile.css` |

## Motion

Values found in `src/styles/profile.css` (no tokens declared):

- Hover/color transitions: `0.2s ease` and `0.25s ease`.
- Panel entrance: `panel-enter 0.4s ease`.
- Decorative ring: `ring-rotate 8s linear infinite`.
- No `prefers-reduced-motion` handling exists in the source.

## Spacing

No spacing tokens in the source.

## Component rules

- Profile page background: cream with a 3% dotted azulejo-like pattern (`.profile-bg-pattern`, 60px grid).
- Cards: white surface, `--radius-md`/`--radius-lg`, `--shadow-sm` to `--shadow-md`.
- Headings use `--font-display`; body and controls use `--font-body`.
