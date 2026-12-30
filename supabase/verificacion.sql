-- =====================================================================
-- NexoWeb · FASE 1 · Verificación rápida (no modifica nada)
-- Ejecutar después de las migraciones 001–004 y adjuntar el resultado
-- como evidencia de los criterios de aceptación (RLS, tabla, triggers).
-- =====================================================================

-- 1) RLS activo en las 4 tablas (debe devolver rls_activo = true en todas)
select c.relname                                          as tabla,
       c.relrowsecurity                                   as rls_activo,
       (select count(*) from pg_policies p
         where p.schemaname = 'public' and p.tablename = c.relname) as politicas
from pg_class c
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('clientes', 'mensajes', 'usuarios', 'auditoria')
order by c.relname;

-- 2) Triggers de auditoría inmutable y updated_at instalados
select event_object_table as tabla, trigger_name, event_manipulation
from information_schema.triggers
where trigger_schema = 'public'
  and event_object_table in ('clientes', 'auditoria')
order by 1, 2;

-- 3) La función transaccional del formulario NO es ejecutable por anon
select p.proname as funcion,
       has_function_privilege('anon', p.oid, 'execute')          as anon_puede,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_puede,
       has_function_privilege('service_role', p.oid, 'execute')  as service_role_puede
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('api_crear_lead', 'tg_set_updated_at', 'tg_auditoria_inmutable')
order by p.proname;
