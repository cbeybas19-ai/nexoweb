# NexoWeb — Página de Ventas de Servicios Web

Sitio corporativo de venta de servicios de creación y mantenimiento de páginas web, con
panel interno y base de datos cifrada (Fase 1).

**URL:** https://cbeybas19-ai.github.io/nexoweb/

## Estructura

```
index.html          → Página principal (10 secciones)
css/styles.css      → Estilos (responsive 320–1920)
js/config.js        → Configuración pública (URL de la función de guardado, número WhatsApp)
js/main.js          → Menú, animaciones, formulario → BD + WhatsApp, cookies
legal/              → Privacidad, Términos, Cookies (borradores — pendiente abogado)
panel/              → Panel interno: Login, Leads, Clientes, Auditoría (noindex)
supabase/           → Fase 1: migraciones SQL, Edge Functions (Deno), script de rotación de clave
tests/              → Pruebas unitarias locales de cripto, Argon2id, JWT y validación
docs/               → Documentación (FASE1-BD-CIFRADO.md: arquitectura, reglas, despliegue y checklist)
robots.txt          → SEO (bloquea /panel/)
sitemap.xml         → Mapa del sitio
```

## Tecnología

- HTML/CSS/JS puro — **sin frameworks** para el sitio y el panel
- CSP estricta de seguridad (permite conexión solo al dominio del proyecto Supabase)
- **Fase 1 — Base de datos + cifrado** (código completo; despliegue pendiente de proyecto Supabase):
  - Supabase/PostgreSQL con 4 tablas: `clientes`, `mensajes`, `usuarios`, `auditoria`
  - RLS activo en todas las tablas (sin sesión no se lee nada; nadie accede directo salvo las Edge Functions)
  - Contraseñas con Argon2id; teléfono y email cifrados con AES-256-GCM campo por campo
  - La llave maestra vive solo en variables de entorno/secretos (nunca en el repo)
  - El formulario guarda primero en la base (cifrado) y luego abre WhatsApp; si la BD o el WhatsApp fallan, el otro canal sigue funcionando
  - Panel con roles `admin`, `comercial`, `lectura` y auditoría de quién vio qué y cuándo
  - Detalle completo, reglas y pasos de despliegue: [`docs/FASE1-BD-CIFRADO.md`](docs/FASE1-BD-CIFRADO.md)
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
- Colores: variables en `css/styles.css` (`:root`)
