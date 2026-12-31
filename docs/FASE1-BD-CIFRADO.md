# NexoWeb · Fase 1 — Base de datos + cifrado

Implementación del plan de Bruno (`PLAN-LEONARDO-BaseDatos-Rediseño.md`, F1.1–F1.9).
**Estado:** código completo y probado en local (19/19 pruebas unitarias, SQL validado con el
parser real de PostgreSQL, panel probado en navegador con los 3 roles). **Pendiente de
despliegue y verificación en vivo**: falta un proyecto Supabase (URL + llaves) para ejecutar
las migraciones, desplegar las Edge Functions y correr los 9 criterios de aceptación contra
la base real.

---

## 1. Arquitectura

```
Visitante
  │  HTTPS (formulario)
  ▼
js/main.js ──► Edge Function `guardar-lead` ──► validación servidor
  │                 │  AES-256-GCM campo por campo (ENCRYPTION_KEY)
  │                 ▼
  │            Postgres (Supabase)  ← RLS activo, sin lectura para anon/authenticated
  │            api_crear_lead(): clientes + mensajes + auditoria (1 transacción)
  │                 │
  │                 ▼ (opcional) aviso por webhook (WHATSAPP_WEBHOOK_URL)
  │  ◄── { ok, lead_id, whatsapp_url }
  ▼
WhatsApp (wa.me)  ← la pestaña se abre antes del fetch (no la bloquea el navegador)
                    Si la BD falla, el respaldo abre WhatsApp igual.

Equipo interno
  │  panel/index.html (estático, noindex)
  ▼
panel-login  ──► Argon2id contra `usuarios` ──► JWT de sesión (8 h, HS256 con SESSION_SECRET)
  │
  ▼
panel-api ──► valida JWT + usuario activo en BD ──► aplica rol ──► descifra solo al abrir ficha
              └─► escribe en `auditoria` (quién vio qué y cuándo)
```

- **Nada del backend corre en el navegador**: `ENCRYPTION_KEY`, `SESSION_SECRET`, `SETUP_TOKEN`
  y `SUPABASE_SERVICE_ROLE_KEY` viven solo como secretos de las Edge Functions.
- El panel habla **solo** con las Edge Functions; nunca directamente con la base de datos.
- Formato del dato cifrado en BD: `enc:v1:<iv hex 24>:<ciphertext+tag GCM hex>`.

### Archivos

```
supabase/
  migrations/
    001_tablas.sql          → clientes, mensajes, usuarios, auditoria + índices
    002_auditoria.sql       → trigger updated_at + auditoría inmutable (no update/delete/truncate)
    003_rls.sql             → RLS en las 4 tablas + revoke total a anon/authenticated
    004_crear_lead_rpc.sql  → api_crear_lead(): inserta cliente + mensaje + auditoría (atómico)
  verificacion.sql          → consultas de evidencia (RLS, triggers, permisos de ejecución)
  functions/
    _shared/crypto.ts       → AES-256-GCM (cifrar/descifrar/enmascarar)
    _shared/argon2.ts       → Argon2id (hash-wasm, PHC: m=19456 KiB, t=2, p=1)
    _shared/jwt.ts          → JWT HS256 firmar/verificar (sesión del panel)
    _shared/validate.ts     → validación de servidor (lead, contraseña, email, IP, URL WhatsApp)
    _shared/http.ts         → CORS por lista blanca + respuestas JSON
    _shared/db.ts           → cliente REST con service_role + registrarAuditoria()
    guardar-lead/index.ts   → formulario público → cifra → BD → aviso → URL de WhatsApp
    panel-login/index.ts    → login con Argon2id → JWT + auditoría (login / login_fallido)
    panel-api/index.ts      → API del panel con control de roles + auditoría + descifrado
    crear-usuario/index.ts  → bootstrap del primer admin (SETUP_TOKEN) y alta de usuarios
  scripts/rotar-clave.ts    → rotación de ENCRYPTION_KEY (regla 10)
  .env.example              → SOLO nombres de variables (sin valores)
panel/
  index.html · panel.css · panel.js · config.js   → Login, Leads, Clientes, Auditoría
js/config.js                → configuración pública del sitio (URL de la función, número WhatsApp)
tests/                      → 19 pruebas unitarias (node --test)
```

---

## 2. Las 10 reglas del plan → dónde se cumplen

| # | Regla | Dónde / cómo |
|---|-------|--------------|
| 1 | Contraseñas con Argon2id (nunca texto plano) | `_shared/argon2.ts`; `usuarios.password_hash` guarda `$argon2id$v=19$m=19456,t=2,p=1$<sal>$<hash>`. `panel-login` verifica con comparación de tiempo constante. Mínimo 12 caracteres con mayúscula, minúscula y número. |
| 2 | Datos sensibles cifrados campo por campo (AES-256) | `_shared/crypto.ts` (AES-256-GCM, IV aleatorio de 96 bits, autenticado). `guardar-lead` cifra `telefono` y `email` antes de guardar; `panel-api` descifra solo al abrir la ficha. En BD se ve `enc:v1:…`. |
| 3 | La llave maestra solo en `.env` (nunca en código/repo) | `ENCRYPTION_KEY` solo se lee de `Deno.env` en las Edge Functions; `.env` y variantes están en `.gitignore`; el repo solo contiene `supabase/.env.example` con nombres. |
| 4 | Todo por HTTPS | GitHub Pages (HTTPS) y Supabase Edge Functions (HTTPS). |
| 5 | Claves distintas para cada cosa | `ENCRYPTION_KEY` (cifrado de campos), `SESSION_SECRET` (firma de sesiones del panel), `SETUP_TOKEN` (bootstrap admin), `SUPABASE_SERVICE_ROLE_KEY` (BD, la inyecta Supabase). |
| 6 | El sitio público solo puede insertar | El sitio público llama a `guardar-lead`, que solo ejecuta `api_crear_lead` (INSERT). `anon` no tiene permisos sobre ninguna tabla. |
| 7 | RLS activo en todas las tablas; sin sesión no se lee nada | `003_rls.sql`: `enable row level security` en las 4 tablas + `revoke all` a `anon` y `authenticated`; cero políticas para esos roles = denegación por defecto. Solo `service_role` (dentro de las funciones) accede. |
| 8 | Respaldos verificados | **Pendiente**: Supabase programará backups según plan; falta hacer y documentar una **restauración de prueba** cuando exista el proyecto. |
| 9 | Nunca registrar datos sensibles | `console.error` solo emite mensajes genéricos; la auditoría guarda acción/tabla/id/IP, jamás el contenido de teléfono, email o mensaje. `rotar-clave.ts` solo imprime conteos. |
| 10 | Revocar/rotar credenciales al salir del equipo | Desactivar usuario (`usuarios.activo = false` corta su sesión en la siguiente petición); rotar `SESSION_SECRET` invalida todas las sesiones; `SETUP_TOKEN` se cambia al terminar el bootstrap; `scripts/rotar-clave.ts` recifra todos los datos con una `ENCRYPTION_KEY` nueva. Procedimiento al final de este documento. |

---

## 3. Roles del panel

| Acción | admin | comercial | lectura |
|--------|:-----:|:---------:|:-------:|
| Ver leads (lista y ficha) | Sí | Sí | Sí, con teléfono/correo **enmascarados** (`30•••67`) |
| Cambiar estado del lead | Sí | Sí | No (el control no se muestra y el servidor responde 403) |
| Ver Clientes (lista enmascarada) | Sí | No | No |
| Abrir ficha de Cliente (datos descifrados) | Sí | No | No |
| Ver Auditoría | Sí | No | No |
| Crear usuarios | Sí | No | No |

- Cada apertura de ficha (lead o cliente) escribe una fila en `auditoria` con usuario, acción `ver`, tabla, id del registro, IP y fecha.
- El servidor **siempre** vuelve a consultar el usuario en la BD y su rol (no confía en el rol del JWT si cambió o fue desactivado).
- No existe ninguna función para editar precios: comercial no puede tocar precios.
- 2FA (TOTP): columna `usuarios.totp_secret` reservada; pendiente Fase 2 según el plan.

---

## 4. Puesta en marcha (cuando exista el proyecto Supabase)

> **Responsable: Bruno (técnico).** Elena asignó la base de datos a Bruno: crear el proyecto
> Supabase, ejecutar las migraciones, desplegar las Edge Functions, cargar los secretos,
> crear el primer admin y dejar el respaldo restaurado. El repo no tiene secretos: todo lo que
> sigue se hace en Supabase y en el equipo de Bruno, nunca se commitea.
>
> **Entregables de Bruno para que Leonardo conecte y verifique en vivo:**
> 1. `Project URL` y `anon key` (públicas) → van en `js/config.js` y `panel/config.js`.
> 2. Confirmación de las 4 Edge Functions desplegadas con `--no-verify-jwt` y secretos cargados.
> 3. Salida de `verificacion.sql` (RLS activo ×4, `anon_puede = false`).
> 4. Usuario admin de prueba creado (credenciales por canal privado, nunca en el repo).
> 5. Evidencia de respaldo restaurado (criterio 8).
>
> `service_role`, `ENCRYPTION_KEY`, `SESSION_SECRET` y `SETUP_TOKEN` se quedan **solo** en
> Supabase; no se comparten por el repo ni por chat.

### 4.1 Crear el proyecto y ejecutar el SQL

1. Crear el proyecto en Supabase (plan free) y anotar `Project URL`, `service_role`.
2. En **SQL Editor**, ejecutar en orden: `001_tablas.sql`, `002_auditoria.sql`, `003_rls.sql`, `004_crear_lead_rpc.sql`.
3. Ejecutar `verificacion.sql` y guardar la salida como evidencia (debe mostrar `rls_activo = true` en las 4 tablas y `anon_puede = false` en las funciones).

### 4.2 Generar secretos

```powershell
# 32 bytes en base64 para AES-256
$enc = [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Max 256 }))
$ses = [Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Max 256 }))
$tok = [Convert]::ToBase64String((1..24 | ForEach-Object { Get-Random -Max 256 }))
```

O con OpenSSL: `openssl rand -base64 32` / `openssl rand -base64 48`.

### 4.3 Desplegar las Edge Functions

Con Supabase CLI (`supabase login`, `supabase link --project-ref <ref>`):

```powershell
supabase functions deploy guardar-lead  --no-verify-jwt
supabase functions deploy panel-login   --no-verify-jwt
supabase functions deploy panel-api     --no-verify-jwt
supabase functions deploy crear-usuario --no-verify-jwt
```

> `--no-verify-jwt` es obligatorio: estas funciones tienen su propia autenticación
> (formulario público, JWT propio de sesión del panel o `SETUP_TOKEN`). Si se despliegan
> desde el dashboard, desactivar **"Enforce JWT verification"** en cada función.

Secretos (dashboard → Edge Functions → Secrets, o `supabase secrets set`):

```
ENCRYPTION_KEY=<base64 32 bytes>
SESSION_SECRET=<mínimo 32 caracteres>
SETUP_TOKEN=<mínimo 16 caracteres>
WHATSAPP_NUMBER=57XXXXXXXXXX        (pendiente número real)
WHATSAPP_WEBHOOK_URL=               (opcional)
ALLOWED_ORIGINS=https://cbeybas19-ai.github.io
```

`SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` las inyecta Supabase automáticamente.

### 4.4 Crear el primer administrador (sin contraseñas en código)

```powershell
curl.exe -X POST "https://<ref>.supabase.co/functions/v1/crear-usuario" `
  -H "Content-Type: application/json" `
  -d '{"setup_token":"<SETUP_TOKEN>","nombre":"Nombre Real","email":"admin@tudominio.co","password":"<mínimo 12, mayúscula, minúscula y número>"}'
```

El primer usuario creado es **siempre** `admin`. Después, para crear más usuarios, llamar al
mismo endpoint con `Authorization: Bearer <token de admin>` y añadir `"rol":"comercial"` o
`"lectura"`. Cuando ya exista un admin, el `SETUP_TOKEN` deja de servir.

### 4.5 Conectar el sitio y el panel

- `js/config.js`: `guardarLeadUrl: "https://<ref>.supabase.co/functions/v1/guardar-lead"` y `whatsappNumber: "57…"` (público, sin secretos).
- `panel/config.js`: `apiBase: "https://<ref>.supabase.co/functions/v1"`.
- El CSP de `index.html` y `panel/index.html` ya permite `connect-src https://*.supabase.co`.
- Subir el cambio de `config.js` (bump `?v=` en `index.html`/`panel/index.html`) para que producción lo tome.
- Cuando exista dominio propio, agregarlo a `ALLOWED_ORIGINS` (separado por coma) y al CSP si cambia de origen.

---

## 5. Criterios de aceptación (9 puntos del plan)

> Los puntos "pendiente de proyecto" corresponden a la puesta en marcha de la base de datos a
> cargo de **Bruno (técnico)**; cuando esté desplegada, Leonardo conecta el sitio/panel y
> levanta la evidencia de cada punto.

| # | Criterio | Estado | Cómo se verifica / evidencia |
|---|----------|--------|------------------------------|
| 1 | RLS activo en las 4 tablas; `curl` sin sesión no lee nada | ⏳ pendiente de proyecto | `verificacion.sql` punto 1 (rls_activo = true ×4). Luego: `curl.exe "https://<ref>.supabase.co/rest/v1/clientes?select=*" -H "apikey: <anon>" -H "Authorization: Bearer <anon>"` → debe responder `permission denied` (401/403), nunca filas. |
| 2 | Contraseñas con Argon2id; sin texto plano en un dump | ⏳ pendiente de proyecto (probado en unitarias) | `select email, left(password_hash, 30) from usuarios;` → empieza `$argon2id$v=19$m=19456,t=2,p=1$`. `pg_dump` / Table Editor: no aparece ninguna contraseña. |
| 3 | Teléfono y email cifrados en BD | ⏳ pendiente de proyecto (probado en unitarias) | Enviar el formulario real y en Table Editor: `clientes.telefono` y `clientes.email` empiezan `enc:v1:`. `mensajes.telefono` igual. En el panel admin se ven descifrados al abrir la ficha. |
| 4 | `ENCRYPTION_KEY` fuera del repo | ✅ verificable ya | `git grep -n "ENCRYPTION_KEY"` solo muestra documentación, `.env.example` (sin valor) y `Deno.env.get`. `git ls-files | Select-String "\.env$"` no devuelve nada. |
| 5 | Formulario → BD → aviso WhatsApp probado con datos reales | ⏳ pendiente de proyecto | Enviar el formulario en producción; comprobar fila en `mensajes`+`clientes`, que se abrió WhatsApp y que en `auditoria` quedó `crear/mensajes`. Probar también con `WHATSAPP_WEBHOOK_URL` vacío/fallando: el lead debe quedar guardado igual. |
| 6 | Login del panel y roles respetados | ✅ UI probada en navegador con mock · ⏳ backend en vivo | admin ve todo; comercial solo Leads y puede cambiar estado; lectura solo ve con datos enmascarados. Forzar `action:"clientes.list"` con token de comercial/lectura → 403. |
| 7 | La auditoría registra accesos (quién vio qué y cuándo) | ✅ lógica y UI probadas con mock · ⏳ en vivo | Abrir una ficha de cliente con admin y consultar `auditoria`: fila `ver/clientes/<id>/<usuario>/<fecha>/<ip>`. El trigger impide editar/borrar/truncar `auditoria`. |
| 8 | Respaldo restaurado y verificado | ⏳ pendiente de proyecto | Tomar respaldo (Supabase → Database → Backups / `pg_dump`), restaurar en un proyecto o esquema de prueba y verificar conteos de las 4 tablas. Documentar fecha y resultado. |
| 9 | `npm audit` = 0 vulnerabilidades | ✅ **0 vulnerabilities** | `npm audit` en la carpeta del repo (dependencia única de pruebas: `hash-wasm`). |

**Pruebas locales ya ejecutadas:** `npm test` → 19/19 en verde (AES-256-GCM, Argon2id, JWT, validación);
las 5 sentencias SQL parsean con `libpg-query` (PostgreSQL real); `node --check` OK en JS y TS;
panel probado en navegador con los 3 roles y login fallido; página sin desbordes horizontales en
320/375 px con el campo trampa.

---

## 6. Procedimiento de salida de un miembro del equipo (regla 10)

1. Desactivar su usuario: `update public.usuarios set activo = false where email = '...';` (su sesión muere en la siguiente petición).
2. Cambiar `SESSION_SECRET` en los secrets de Supabase y redesplegar (invalida todas las sesiones abiertas).
3. Si salió quien hizo el bootstrap, cambiar también `SETUP_TOKEN`.
4. Si hubo sospecha de fuga de la llave maestra: generar nueva `ENCRYPTION_KEY`, ejecutar `supabase/scripts/rotar-clave.ts` con `OLD_ENCRYPTION_KEY`/`NEW_ENCRYPTION_KEY` (hacer respaldo antes), luego actualizar el secret y redesplegar.
5. Revisar `auditoria` del periodo y dejar constancia.

---

## 7. Pendientes / bloqueos

- **Bloqueo principal (en manos de Bruno, técnico):** Elena asignó la base de datos a Bruno. Hasta que él cree el proyecto Supabase, ejecute las migraciones, despliegue las funciones y cargue los secretos, no se pueden verificar en vivo los puntos 1, 2, 3, 5, 6, 7 y 8. Cuando Bruno entregue `Project URL` + `anon key` y la evidencia de `verificacion.sql`, Leonardo conecta `js/config.js` y `panel/config.js`, publica y corre el checklist completo. Los secretos (`service_role`, `ENCRYPTION_KEY`, `SESSION_SECRET`, `SETUP_TOKEN`) los maneja Bruno únicamente dentro de Supabase.
- Número real de WhatsApp (reemplaza `57000000000` en el sitio y `WHATSAPP_NUMBER` en las funciones).
- Respaldo + restauración de prueba (criterio 8).
- 2FA del panel: Fase 2 (columna `totp_secret` ya reservada).
- Aviso automático por WhatsApp: `WHATSAPP_WEBHOOK_URL` es opcional; sin webhook, el aviso es el mensaje que el visitante envía por WhatsApp y el lead ya quedó en BD. Falta definir el proveedor (WhatsApp Cloud API, CallMeBot, etc.) cuando exista el número real.
- El panel no tiene pantalla de gestión de usuarios (no estaba en el plan): los usuarios adicionales se crean por API con `crear-usuario` + token de admin (se puede añadir pantalla luego si se pide).
