# NexoWeb — Página de Ventas de Servicios Web

Sitio corporativo de venta de servicios de creación y mantenimiento de páginas web, con
rediseño visual cálido (Fase 2), panel interno y base de datos cifrada (Fase 1).

**URL:** https://cbeybas19-ai.github.io/nexoweb/

## Estructura

```
index.html          → Página principal (10 secciones)
css/styles.css      → Estilos (responsive 320–1920)
js/config.js        → Configuración pública (URL de la función de guardado, número WhatsApp)
js/main.js          → Menú, animaciones, formulario → BD + WhatsApp, cookies
img/                → Logo oficial (logo-nexoweb.svg), fotos WebP de muestra (Unsplash) del hero, "Así trabajamos", portafolio y OG
legal/              → Privacidad, Términos, Cookies (borradores — pendiente abogado)
panel/              → Panel interno: Login, Leads, Clientes, Auditoría (noindex)
supabase/           → Fase 1: migraciones SQL, Edge Functions (Deno), script de rotación de clave
tests/              → Pruebas unitarias locales de cripto, Argon2id, JWT y validación
docs/               → FASE1-BD-CIFRADO.md (arquitectura, reglas, despliegue y checklist) y FASE2-REDISENO.md
robots.txt          → SEO (bloquea /panel/)
sitemap.xml         → Mapa del sitio
```

## Tecnología

- HTML/CSS/JS puro — **sin frameworks** para el sitio y el panel
- CSP estricta de seguridad (permite conexión solo al dominio del proyecto Supabase)
- **Fase 1 — Base de datos + cifrado** (código completo; despliegue a cargo de **Bruno, técnico** — ver [`docs/FASE1-BD-CIFRADO.md`](docs/FASE1-BD-CIFRADO.md) §4):
  - Supabase/PostgreSQL con 4 tablas: `clientes`, `mensajes`, `usuarios`, `auditoria`
  - RLS activo en todas las tablas (sin sesión no se lee nada; nadie accede directo salvo las Edge Functions)
  - Contraseñas con Argon2id; teléfono y email cifrados con AES-256-GCM campo por campo
  - La llave maestra vive solo en variables de entorno/secretos (nunca en el repo)
  - El formulario guarda primero en la base (cifrado) y luego abre WhatsApp; si la BD o el WhatsApp fallan, el otro canal sigue funcionando
  - Panel con roles `admin`, `comercial`, `lectura` y auditoría de quién vio qué y cuándo
  - Detalle completo, reglas y pasos de despliegue: [`docs/FASE1-BD-CIFRADO.md`](docs/FASE1-BD-CIFRADO.md)
- **Fase 2 — Rediseño visual "ambiente laboral"** (paleta Opción 2 Cálido, decidida por Elena):
  - Paleta cálida sobria (terracota `#9a3412`, tinta marrón `#261a12`, marfil `#fffdf9`, arena `#f8f1e7`) con contraste AA
  - Hero con foto de ambiente de trabajo + degradado cálido, franja "Así trabajamos" con 3 fotos y sellos de seguridad (HTTPS cifrado · Datos protegidos Ley 1581 · Respaldo diario)
  - Imágenes gratuitas de Unsplash optimizadas a WebP y marcadas como **"muestra"**; sin caras de banco
  - **Cifras y testimonios en blanco** (no se inventan datos); los contadores animados no se agregaron
  - Detalle, créditos y verificación: [`docs/FASE2-REDISENO.md`](docs/FASE2-REDISENO.md)
- Cumple Ley 1581 (casilla de privacidad obligatoria + banner de cookies)

## Pruebas locales

```powershell
npm install
npm test          # 19 pruebas: AES-256-GCM, Argon2id, JWT, validación, URL de WhatsApp
npm audit         # 0 vulnerabilidades
```

## Configuración pública (sin secretos)

- `js/config.js` → `guardarLeadUrl` (URL de la Edge Function `guardar-lead`) y `whatsappNumber`.
  Si `guardarLeadUrl` está vacío, el formulario funciona como antes: abre WhatsApp directamente.
- `panel/config.js` → `apiBase` (URL base de las Edge Functions). Mientras esté vacío, el panel
  muestra el aviso "Panel pendiente de configurar".

## Personalización

- Precios y textos: buscar `EDITAR` en `index.html`
- Colores: variables en `css/styles.css` (`:root`, paleta "2 Cálido"); el panel replica los mismos tonos en `panel/panel.css`
- Logo: `img/logo-nexoweb.svg` (cabecera, pie, legal, panel, favicon y OG)
- Imágenes de muestra: `img/*.webp` (reemplazar por fotos reales del equipo cuando existan y quitar la etiqueta "muestra")
- Al agregar o cambiar CSS/JS/imágenes, subir la versión `?v=` en `index.html` y en `legal/*.html`
