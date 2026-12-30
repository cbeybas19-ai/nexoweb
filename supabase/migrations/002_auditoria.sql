-- =====================================================================
-- NexoWeb · FASE 1 · Migración 002 — Triggers: updated_at y auditoría inmutable
-- =====================================================================

-- updated_at automático en clientes
create or replace function public.tg_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_clientes_updated_at on public.clientes;
create trigger trg_clientes_updated_at
before update on public.clientes
for each row execute function public.tg_set_updated_at();

-- La auditoría es evidencia: solo se inserta, nunca se edita ni se borra
create or replace function public.tg_auditoria_inmutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'La tabla auditoria es de solo inserción';
end;
$$;

drop trigger if exists trg_auditoria_inmutable on public.auditoria;
create trigger trg_auditoria_inmutable
before update or delete on public.auditoria
for each row execute function public.tg_auditoria_inmutable();

drop trigger if exists trg_auditoria_no_truncate on public.auditoria;
create trigger trg_auditoria_no_truncate
before truncate on public.auditoria
for each statement execute function public.tg_auditoria_inmutable();
