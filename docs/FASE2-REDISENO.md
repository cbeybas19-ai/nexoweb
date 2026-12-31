# Fase 2 — Rediseño visual "ambiente laboral"

Decisión de Elena (2026-12-29): paleta **Opción 2 — Cálido**, imágenes gratuitas de banco
para hero / "Así trabajamos" / portafolio de muestra, y **cifras y testimonios en blanco**
(no se inventan datos ni se usan caras de banco para equipo o testimonios).

## 1. Paleta cálida (2 Cálido)

Definida en `css/styles.css` (`:root`) y replicada en `panel/panel.css` y en el favicon.

| Variable | Color | Uso |
| --- | --- | --- |
| `--primario` | `#9a3412` (terracota) | Cintillos, enlaces, botones primarios, bordes activos |
| `--primario-oscuro` | `#7c2d12` | Hover, enlaces de contacto |
| `--primario-suave` | `rgba(154, 52, 18, 0.08)` | Fondos suaves, iconos y avatares |
| `--acento` | `#f59e0b` (ámbar) | Etiqueta "muestra" |
| `--tinta` | `#261a12` (marrón profundo) | Texto principal, franja de confianza, seguridad, pie |
| `--tinta-suave` | `#5b4a3f` | Texto secundario (contraste 8.4:1 sobre blanco) |
| `--fondo` | `#fffdf9` (marfil) | Fondo general |
| `--fondo-suave` | `#f8f1e7` (arena) | Secciones alternas, campos del formulario |
| `--borde` | `#e8dccd` | Bordes y separadores |
| `--whatsapp` / `--whatsapp-oscuro` | `#12844a` / `#0e6b3b` | Botones y enlace de WhatsApp (sin cambios) |

Contrastes verificados (WCAG AA): primario sobre blanco 7.3:1; tinta sobre fondo 16:1;
texto claro sobre `--tinta` > 10:1; etiqueta de muestra `#422006` sobre `#f59e0b` 7.2:1.
`theme-color` pasa a `#9a3412`.

## 2. Imágenes (banco gratuito, licencia Unsplash)

Todas son **fotografías de muestra** (se indican como "muestra" en la página, en el `alt` y en
los créditos del pie). No se presentan como trabajos propios ni como el equipo real.
Optimizadas a **WebP** (17–59 KB cada una), con `width`/`height` para evitar CLS y
`loading="lazy" decoding="async"` salvo el hero (que usa `fetchpriority="high"`, `srcset` y
`preload` responsivo). La CSP `img-src 'self'` ya las sirve localmente.

| Archivo | Uso | Origen (Unsplash) |
| --- | --- | --- |
| `img/hero-ambiente-800.webp`, `img/hero-ambiente-1600.webp` | Fondo del hero (escritorio con portátil, cuaderno, café y teléfono) + degradado cálido | `https://images.unsplash.com/photo-1499750310107-5fef28a66643` |
| `img/ambiente-diseno.webp` | "Así trabajamos" · Diseño y aprobación | `https://images.unsplash.com/photo-1434030216411-0b793f4b4173` |
| `img/ambiente-programacion.webp` | "Así trabajamos" · Programación y pruebas | `https://images.unsplash.com/photo-1498050108023-c5249f4df085` |
| `img/ambiente-soporte.webp` | "Así trabajamos" · Soporte y cambios | `https://images.unsplash.com/photo-1499951360447-b19be8fe80f5` |
| `img/muestra-restaurante.webp` | Portafolio · Restaurante La Mesa (muestra) | `https://images.unsplash.com/photo-1517248135467-4c7edcad34c4` |
| `img/muestra-tienda.webp` | Portafolio · Tienda Moda Local (muestra) | `https://images.unsplash.com/photo-1441986300917-64674bd600d8` |
| `img/muestra-servicio.webp` | Portafolio · Servicios Técnicos (muestra) | `https://images.unsplash.com/photo-1581092918056-0c4c3acd3789` |
| `img/og-plantilla.webp` | Imagen para compartir (Open Graph 1200×630), foto del hero + texto de marca | Derivada de la foto del hero |

Fuente: Unsplash (https://unsplash.com/license — uso gratuito, sin atribución obligatoria).
Créditos visibles en el pie: "Fotografías de muestra: Unsplash (uso libre)".

## 2.1 Logo de la empresa

Elena aportó el logo oficial (N de nodos de red con órbita luminosa sobre placa azul oscuro).
Se vectorizó como `img/logo-nexoweb.svg` (4,3 KB, SVG con degradados y filtros de brillo) y se usa en:

- Cabecera y pie de `index.html`, y cabecera de las 3 páginas legales.
- Cabecera del panel interno (`panel/index.html`).
- Favicon de la página, legal y panel (`<link rel="icon" type="image/svg+xml">`).
- Imagen Open Graph `img/og-plantilla.webp` (compuesta con el nuevo logo).

El logo conserva su azul/cian original sobre placa azul oscuro; el resto del sitio mantiene
la paleta 2 Cálido aprobada. Si se desea que la paleta del sitio siga los azules del logo,
es un cambio solo de variables CSS en `css/styles.css` y `panel/panel.css`.

## 3. Cambios en la página

- **Hero**: foto de ambiente de trabajo a sangre + degradado cálido oscuro a la izquierda;
  titular, subtítulo, botones y tarjetas existentes encima (copy sin cambios). Etiqueta
  "Imagen de muestra · Unsplash". Botón secundario "Ver planes" con estilo claro para fondo oscuro.
- **Franja "Así trabajamos"** (`#asi-trabajamos`): 3 fotos de ambiente laboral con captions
  sobrios y etiqueta "muestra" en cada una, ubicada después de "Cómo trabajamos".
- **Portafolio**: las tarjetas de muestra pasan de iconos SVG a fotos de banco etiquetadas
  "muestra" (siguen siendo muestras de referencia, no trabajos entregados).
- **Sellos de seguridad** (`#seguridad`): franja oscura con 3 sellos e iconos SVG de línea:
  HTTPS cifrado · Datos protegidos · Ley 1581 · Respaldo diario.
- **Testimonios**: se mantienen **en blanco** (texto "Testimonio pendiente de entrega
  (Comercial)" / "Por definir"); se reemplazaron las iniciales por un icono de cita para no
  simular personas. **No** se agregaron fotos ni caras de banco.
- **Contadores animados**: **no se agregaron** (no hay cifras reales certificadas).
- **Formulario**: nota actualizada porque desde Fase 1 los datos sí se guardan en la base
  ("Usamos tus datos solo para responder a tu solicitud."); se corrigió la alineación de la
  casilla de privacidad.
- **Pie**: créditos de fotos de muestra y colores cálidos.
- **Legal y panel**: favicon y logo oficial, paleta cálida y variables CSS actualizadas
  (`styles.css?v=5` en legal; `panel.css?v=3` en panel).
- **Logo oficial**: `img/logo-nexoweb.svg` en cabecera, pie, legal, panel, favicon y OG.
- Archivos nuevos: `img/*.webp`, `img/logo-nexoweb.svg`, `docs/FASE2-REDISENO.md`.

## 4. Verificación local (Playwright + Lighthouse, 2026-12-30)

- Sin scroll horizontal a 320, 375, 414, 768, 1024, 1280 y 1920 px; las 7 imágenes cargan
  (`naturalWidth > 0`), sin errores de consola.
- Páginas legales y panel responden 200, sin overflow y con la paleta cálida aplicada.
- Lighthouse local (`http://localhost:3030/`): Rendimiento 99 · Accesibilidad 100 ·
  Buenas prácticas 100 · SEO 100.
- Sin cambios de copy en las 10 secciones salvo la nota del formulario (hecho de Fase 1).
