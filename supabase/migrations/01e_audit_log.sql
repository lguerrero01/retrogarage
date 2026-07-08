-- ============================================================
-- Fase 1e — Logs de auditoría + anular orden con motivo
-- Correr en Supabase > SQL Editor
-- ============================================================

create table if not exists public.audit_log (
  id          uuid primary key default gen_random_uuid(),
  action      text not null,
  actor_id    uuid references auth.users(id) on delete set null,
  actor_name  text not null default '',
  entity      text not null default '',
  entity_id   text,
  reason      text not null default '',
  details     jsonb,
  created_at  timestamptz not null default now()
);

alter table public.audit_log enable row level security;

-- Staff puede registrar eventos
drop policy if exists "audit_insert" on public.audit_log;
create policy "audit_insert" on public.audit_log
  for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and role in ('waiter','chef','admin')));

-- Solo admin puede leer el historial
drop policy if exists "audit_read_admin" on public.audit_log;
create policy "audit_read_admin" on public.audit_log
  for select
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- ── RPC: anular una orden exigiendo motivo (registra y borra atómicamente) ──
create or replace function public.void_order(p_order_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_name text;
  v_order record;
begin
  select role, name into v_role, v_name from public.profiles where id = auth.uid();
  if v_role is null or v_role not in ('waiter','chef','admin') then
    raise exception 'Forbidden: staff role required';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Reason required';
  end if;

  select * into v_order from public.orders where id = p_order_id;
  if not found then
    raise exception 'Order not found';
  end if;

  insert into public.audit_log(action, actor_id, actor_name, entity, entity_id, reason, details)
  values (
    'void_order', auth.uid(), coalesce(v_name, ''), 'order', p_order_id::text, p_reason,
    jsonb_build_object('total', v_order.total, 'table_number', v_order.table_number, 'items', v_order.items)
  );

  delete from public.orders where id = p_order_id;
end;
$$;

revoke all on function public.void_order(uuid, text) from public;
grant execute on function public.void_order(uuid, text) to authenticated;

alter publication supabase_realtime add table public.audit_log;
