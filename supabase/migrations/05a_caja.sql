-- ============================================================
-- Fase 5a — Caja: rol cajera, apertura/cierre, cuadre ciego, X/Z
-- Correr en Supabase > SQL Editor
-- ============================================================

-- Rol cajera
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin','chef','waiter','customer','cashier'));

-- Turnos de caja
create table if not exists public.cash_registers (
  id             uuid primary key default gen_random_uuid(),
  cashier_id     uuid references auth.users(id) on delete set null,
  cashier_name   text not null default '',
  base_amount    numeric(12,2) not null default 0,   -- fondo inicial (USD)
  status         text not null default 'open' check (status in ('open','closed')),
  opened_at      timestamptz not null default now(),
  closed_at      timestamptz,
  -- Conteo físico (cuadre ciego, lo ingresa el cajero)
  counted_usd    numeric(12,2) not null default 0,
  counted_bs     numeric(14,2) not null default 0,
  counted_pos    numeric(12,2) not null default 0,
  exchange_rate  numeric(14,4) not null default 0,
  -- Calculados al cerrar (los ve el dueño/admin)
  expected_cash  numeric(12,2) not null default 0,   -- efectivo esperado (USD)
  counted_cash   numeric(12,2) not null default 0,   -- efectivo real (USD equiv)
  differential   numeric(12,2) not null default 0    -- sobrante(+)/faltante(-)
);

-- Movimientos de caja (entradas / salidas / gastos hormiga)
create table if not exists public.cash_movements (
  id           uuid primary key default gen_random_uuid(),
  register_id  uuid references public.cash_registers(id) on delete cascade,
  type         text not null check (type in ('in','out')),
  amount       numeric(12,2) not null default 0,   -- USD
  reason       text not null default '',
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);

alter table public.cash_registers enable row level security;
alter table public.cash_movements enable row level security;

drop policy if exists "cash_reg_read" on public.cash_registers;
create policy "cash_reg_read" on public.cash_registers
  for select using (public.user_role() in ('admin','cashier'));

drop policy if exists "cash_mov_all" on public.cash_movements;
create policy "cash_mov_all" on public.cash_movements
  for all using (public.user_role() in ('admin','cashier'))
  with check (public.user_role() in ('admin','cashier'));

-- ── Abrir caja ──────────────────────────────────────────────
create or replace function public.open_cash_register(p_base numeric, p_rate numeric)
returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_uid uuid; v_role text; v_name text; v_id uuid;
begin
  v_uid := auth.uid();
  select role, name into v_role, v_name from public.profiles where id = v_uid;
  if v_role not in ('admin','cashier') then raise exception 'Forbidden: cashier role required'; end if;
  if exists (select 1 from public.cash_registers where cashier_id = v_uid and status = 'open') then
    raise exception 'Ya tienes una caja abierta';
  end if;
  insert into public.cash_registers(cashier_id, cashier_name, base_amount, exchange_rate)
  values (v_uid, coalesce(v_name,''), coalesce(p_base,0), coalesce(p_rate,0))
  returning id into v_id;
  return v_id;
end; $fn$;

-- ── Cerrar caja (CIEGO): el cajero solo ingresa lo contado ──
create or replace function public.close_cash_register(
  p_id uuid, p_counted_usd numeric, p_counted_bs numeric, p_counted_pos numeric, p_rate numeric
) returns void language plpgsql security definer set search_path = public as $fn$
declare
  v_uid uuid; v_role text; v_reg record;
  v_cash_sales numeric; v_in numeric; v_out numeric; v_expected numeric; v_counted numeric; v_rate numeric;
begin
  v_uid := auth.uid();
  select role into v_role from public.profiles where id = v_uid;
  if v_role not in ('admin','cashier') then raise exception 'Forbidden'; end if;

  select * into v_reg from public.cash_registers where id = p_id and status = 'open';
  if not found then raise exception 'Caja no encontrada o ya cerrada'; end if;

  v_rate := coalesce(nullif(p_rate,0), nullif(v_reg.exchange_rate,0), 1);

  -- Ventas en efectivo (Bs + divisas) durante el turno
  select coalesce(sum((m->>'amountUsd')::numeric), 0) into v_cash_sales
  from public.payments p, jsonb_array_elements(p.methods) m
  where p.created_at >= v_reg.opened_at
    and (m->>'method') in ('cash_bs','cash_usd');

  select coalesce(sum(amount),0) into v_in  from public.cash_movements where register_id = p_id and type = 'in';
  select coalesce(sum(amount),0) into v_out from public.cash_movements where register_id = p_id and type = 'out';

  v_expected := coalesce(v_reg.base_amount,0) + v_cash_sales + v_in - v_out;
  v_counted  := coalesce(p_counted_usd,0) + coalesce(p_counted_bs,0) / v_rate;

  update public.cash_registers set
    status = 'closed', closed_at = now(),
    counted_usd = coalesce(p_counted_usd,0),
    counted_bs = coalesce(p_counted_bs,0),
    counted_pos = coalesce(p_counted_pos,0),
    exchange_rate = v_rate,
    expected_cash = round(v_expected,2),
    counted_cash = round(v_counted,2),
    differential = round(v_counted - v_expected,2)
  where id = p_id;
end; $fn$;

revoke all on function public.open_cash_register(numeric, numeric) from public;
revoke all on function public.close_cash_register(uuid, numeric, numeric, numeric, numeric) from public;
grant execute on function public.open_cash_register(numeric, numeric) to authenticated;
grant execute on function public.close_cash_register(uuid, numeric, numeric, numeric, numeric) to authenticated;
