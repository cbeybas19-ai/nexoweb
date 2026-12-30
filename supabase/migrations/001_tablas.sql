-- =====================================================================
-- NexoWeb · FASE 1 · Migración 001 — Tablas base (plan F1.1)
-- Pegar en Supabase → SQL Editor y ejecutar. Orden:
--   001_tablas.sql → 002_auditoria.sql → 003_rls.sql → 004_crear_lead_rpc.sql
-- =====================================================================

-- 1. CLIENTES (quien cotiza o contrata)
create table if not exists public.clientes (
  id                   uuid primary key default gen_random_uuid(),
  nombre               text not null check (char_length(nombre) between 2 and 120),
  negocio              text,
  telefono             text not null,                      -- cifrado AES-256-GCM (prefijo enc:v1:)
  email                text,                               -- cifrado AES-256-GCM (prefijo enc:v1:)
  plan_interes         text,                               -- Super Básico / Básico / Crecimiento / Avanzado
  origen               text not null default 'web',        -- web / whatsapp / referido
  consentimiento       boolean not null default false,     -- Ley 1581
  consentimiento_fecha timestamptz,                        -- cuándo aceptó
  created_at           timestamptz not null default now(),
  updated_at           timestamptz
);

-- 2. MENSAJES / LEADS (formulario de contacto)
create table if not exists public.mensajes (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid references public.clientes(id) on delete set null,
  telefono    text,                                        -- cifrado AES-256-GCM (prefijo enc:v1:)
  mensaje     text,
  plan        text,
  estado      text not null default 'nuevo'
              check (estado in ('nuevo', 'contactado', 'cotizado', 'cerrado', 'perdido')),
  created_at  timestamptz not null default now()
);

-- 3. USUARIOS DEL PANEL (equipo interno)
create table if not exists public.usuarios (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null,
  email         text unique not null,                      -- se guarda normalizado en minúsculas
  password_hash text not null,                             -- Argon2id (PHC string). JAMÁS texto plano
  rol           text not null default 'comercial'
                check (rol in ('admin', 'comercial', 'lectura')),
  totp_secret   text,                                      -- 2FA (pendiente fase 2)
  ultimo_acceso timestamptz,
  activo        boolean not null default true,
  created_at    timestamptz not null default now()
);

-- 4. AUDITORÍA (quién hizo qué y cuándo)
create table if not exists public.auditoria (
  id          bigserial primary key,
  usuario_id  uuid references public.usuarios(id) on delete set null,
  accion      text not null
              check (accion in ('ver', 'crear', 'editar', 'eliminar', 'login', 'login_fallido')),
  tabla       text,
  registro_id uuid,
  fecha       timestamptz not null default now(),
  ip          inet
);

-- Índices para el panel y la auditoría
create index if not exists idx_mensajes_created_at on public.mensajes (created_at desc);
create index if not exists idx_mensajes_estado     on public.mensajes (estado);
create index if not exists idx_mensajes_cliente    on public.mensajes (cliente_id);
create index if not exists idx_clientes_created_at on public.clientes (created_at desc);
create index if not exists idx_auditoria_fecha     on public.auditoria (fecha desc);
create index if not exists idx_auditoria_usuario   on public.auditoria (usuario_id);
create index if not exists idx_auditoria_registro  on public.auditoria (tabla, registro_id);
