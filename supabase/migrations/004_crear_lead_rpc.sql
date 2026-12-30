-- =====================================================================
-- NexoWeb · FASE 1 · Migración 004 — Función transaccional del formulario
-- Inserta cliente + mensaje + auditoría en UNA sola transacción (atomicidad).
-- Solo la llama la Edge Function `guardar-lead` con service_role.
-- Los datos sensibles llegan YA CIFRADOS (AES-256-GCM) desde la Edge Function.
-- =====================================================================

create or replace function public.api_crear_lead(
  p_nombre           text,
  p_negocio          text,
  p_telefono_cifrado text,
  p_email_cifrado    text,
  p_plan             text,
  p_mensaje          text,
  p_origen           text default 'web',
  p_ip               inet default null
)
returns table (cliente_id uuid, mensaje_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cliente uuid;
  v_mensaje uuid;
begin
  insert into public.clientes (
    nombre, negocio, telefono, email, plan_interes, origen,
    consentimiento, consentimiento_fecha
  )
  values (
    p_nombre, p_negocio, p_telefono_cifrado, p_email_cifrado, p_plan,
    coalesce(p_origen, 'web'), true, now()
  )
  returning id into v_cliente;

  insert into public.mensajes (cliente_id, telefono, mensaje, plan, estado)
  values (v_cliente, p_telefono_cifrado, p_mensaje, p_plan, 'nuevo')
  returning id into v_mensaje;

  insert into public.auditoria (usuario_id, accion, tabla, registro_id, ip)
  values (null, 'crear', 'mensajes', v_mensaje, p_ip);

  return query select v_cliente, v_mensaje;
end;
$$;

revoke all on function public.api_crear_lead(text, text, text, text, text, text, text, inet)
  from public, anon, authenticated;
grant execute on function public.api_crear_lead(text, text, text, text, text, text, text, inet)
  to service_role;
