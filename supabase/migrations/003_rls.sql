-- =====================================================================
-- NexoWeb · FASE 1 · Migración 003 — RLS en TODAS las tablas (regla 7)
-- "Sin sesión = no se puede leer". El acceso ocurre ÚNICAMENTE por las
-- Edge Functions (service_role), que validan rol, descifran lo mínimo y
-- escriben la auditoría.
-- =====================================================================

alter table public.clientes  enable row level security;
alter table public.mensajes  enable row level security;
alter table public.usuarios  enable row level security;
alter table public.auditoria enable row level security;

-- Defensa en profundidad: los roles públicos de Supabase no tienen privilegios
revoke all on table public.clientes  from anon, authenticated;
revoke all on table public.mensajes  from anon, authenticated;
revoke all on table public.usuarios  from anon, authenticated;
revoke all on table public.auditoria from anon, authenticated;
revoke all on sequence public.auditoria_id_seq from anon, authenticated;

-- No se crean políticas para anon ni authenticated: denegación por defecto.
-- (service_role tiene BYPASSRLS y se usa solo dentro de las Edge Functions).

-- Funciones de trigger: sin permiso de ejecución pública (higiene de seguridad)
revoke execute on function public.tg_set_updated_at()    from public, anon, authenticated;
revoke execute on function public.tg_auditoria_inmutable() from public, anon, authenticated;
