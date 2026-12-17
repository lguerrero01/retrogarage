-- ============================================================
-- Fase 5e — Corregir la caja: fondo inicial, movimientos, Bs y reapertura
-- Correr en Supabase > SQL Editor
-- Los montos de caja se siguen guardando en USD (base_amount, amount), que
-- es lo que suman el cierre y el reporte X/Z. currency + orig_amount guardan
-- lo que se tecleó; el USD lo calcula la base con la tasa del turno
-- (cash_registers.exchange_rate), así editar un monto en Bs no lo reconvierte
-- a la tasa de otro día.
-- ============================================================

alter table public.cash_registers
  add column if not exists base_currency text not null default 'usd' check (base_currency in ('usd','bs')),
  add column if not exists base_orig     numeric(14,2) not null default 0;

alter table public.cash_movements
  add column if not exists currency    text not null default 'usd' check (currency in ('usd','bs')),
  add column if not exists orig_amount numeric(14,2) not null default 0;

-- Monto en USD según la moneda tecleada y la tasa del turno
create or replace function public.cash_to_usd(p_currency text, p_orig numeric, p_rate numeric)
returns numeric language sql immutable as $fn$
  select round(case when p_currency = 'bs'
                    then coalesce(p_orig, 0) / nullif(p_rate, 0)
                    else coalesce(p_orig, 0) end, 2);
$fn$;

-- Movimientos: currency + orig_amount mandan; amount (USD) se deriva
create or replace function public.cash_movement_set_amount()
returns trigger language plpgsql set search_path = public as $fn$
begin
  if new.orig_amount = 0 and new.currency = 'usd' then
    new.orig_amount := new.amount;   -- clientes viejos que solo mandan amount
  end if;
  new.amount := public.cash_to_usd(new.currency, new.orig_amount,
                  (select exchange_rate from public.cash_registers where id = new.register_id));
  if new.amount is null then raise exception 'La caja no tiene tasa para montos en Bs'; end if;
  return new;
end $fn$;

drop trigger if exists trg_cash_movement_set_amount on public.cash_movements;
create trigger trg_cash_movement_set_amount
  before insert or update on public.cash_movements
  for each row execute function public.cash_movement_set_amount();

-- Movimientos: se leen siempre; se crean, editan o borran solo con la caja abierta
drop policy if exists "cash_mov_all" on public.cash_movements;
drop policy if exists "cash_mov_read" on public.cash_movements;
drop policy if exists "cash_mov_write" on public.cash_movements;
create policy "cash_mov_read" on public.cash_movements
  for select using (public.user_role() in ('admin','cashier'));
create policy "cash_mov_write" on public.cash_movements
  for all using (public.user_role() in ('admin','cashier')
                 and exists (select 1 from public.cash_registers r where r.id = register_id and r.status = 'open'));

-- Editar o borrar un movimiento queda en auditoría
create or replace function public.audit_cash_movement_change()
returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  insert into public.audit_log (action, actor_id, actor_name, entity, entity_id, reason, details)
  values (case when tg_op = 'DELETE' then 'cash_movement_delete' else 'cash_movement_edit' end,
          auth.uid(), coalesce((select name from public.profiles where id = auth.uid()), ''),
          'cash_movement', old.id::text, old.reason,
          jsonb_build_object('type', old.type, 'from', old.amount,
                             'to', case when tg_op = 'DELETE' then null else new.amount end,
                             'new_reason', case when tg_op = 'DELETE' then null else new.reason end));
  return coalesce(new, old);
end $fn$;

drop trigger if exists trg_audit_cash_movement_change on public.cash_movements;
create trigger trg_audit_cash_movement_change
  after update or delete on public.cash_movements
  for each row execute function public.audit_cash_movement_change();

-- ── Abrir caja (reemplaza la versión de 05a: el fondo puede ir en Bs) ──
drop function if exists public.open_cash_register(numeric, numeric);
create or replace function public.open_cash_register(
  p_base numeric, p_rate numeric, p_currency text default 'usd', p_orig numeric default null
) returns uuid language plpgsql security definer set search_path = public as $fn$
declare v_uid uuid := auth.uid(); v_name text; v_cur text := coalesce(p_currency, 'usd');
        v_orig numeric := coalesce(p_orig, p_base, 0); v_base numeric; v_id uuid;
begin
  if public.user_role() not in ('admin','cashier') then raise exception 'Forbidden: cashier role required'; end if;
  if exists (select 1 from public.cash_registers where cashier_id = v_uid and status = 'open') then
    raise exception 'Ya tienes una caja abierta';
  end if;
  v_base := public.cash_to_usd(v_cur, v_orig, p_rate);
  if v_base is null then raise exception 'Sin tasa del día no se puede abrir en Bs'; end if;
  select name into v_name from public.profiles where id = v_uid;
  insert into public.cash_registers(cashier_id, cashier_name, base_amount, exchange_rate, base_currency, base_orig)
  values (v_uid, coalesce(v_name,''), v_base, coalesce(p_rate,0), v_cur, v_orig)
  returning id into v_id;
  return v_id;
end; $fn$;

-- ── Corregir el fondo inicial (caja abierta) ────────────────
create or replace function public.update_cash_register_base(p_id uuid, p_currency text, p_orig numeric)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_uid uuid := auth.uid(); v_role text := public.user_role(); v_reg record;
        v_cur text := coalesce(p_currency, 'usd'); v_base numeric;
begin
  select * into v_reg from public.cash_registers where id = p_id;
  if not found then raise exception 'Caja no encontrada'; end if;
  if not (v_role = 'admin' or (v_role = 'cashier' and v_reg.cashier_id = v_uid)) then
    raise exception 'Forbidden';
  end if;
  if v_reg.status <> 'open' then raise exception 'Solo se corrige el fondo de una caja abierta'; end if;
  if coalesce(p_orig, 0) < 0 then raise exception 'El fondo no puede ser negativo'; end if;
  v_base := public.cash_to_usd(v_cur, p_orig, v_reg.exchange_rate);
  if v_base is null then raise exception 'La caja no tiene tasa para montos en Bs'; end if;

  update public.cash_registers
     set base_amount = v_base, base_currency = v_cur, base_orig = coalesce(p_orig, 0)
   where id = p_id;

  insert into public.audit_log (action, actor_id, actor_name, entity, entity_id, reason, details)
  values ('cash_base_change', v_uid, coalesce((select name from public.profiles where id = v_uid), ''),
          'cash_register', p_id::text, '',
          jsonb_build_object('cashier', v_reg.cashier_name, 'from', v_reg.base_amount, 'to', v_base));
end; $fn$;

-- ── Reabrir una caja cerrada por error (solo admin) ─────────
create or replace function public.reopen_cash_register(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_uid uuid := auth.uid(); v_reg record;
begin
  if public.user_role() is distinct from 'admin' then raise exception 'Forbidden: solo admin'; end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'Indica el motivo'; end if;

  select * into v_reg from public.cash_registers where id = p_id;
  if not found then raise exception 'Caja no encontrada'; end if;
  if v_reg.status <> 'closed' then raise exception 'La caja ya está abierta'; end if;
  if exists (select 1 from public.cash_registers
             where cashier_id = v_reg.cashier_id and status = 'open') then
    raise exception 'Ese cajero ya tiene otra caja abierta';
  end if;

  update public.cash_registers set
    status = 'open', closed_at = null,
    counted_usd = 0, counted_bs = 0, counted_pos = 0,
    expected_cash = 0, counted_cash = 0, differential = 0
  where id = p_id;

  insert into public.audit_log (action, actor_id, actor_name, entity, entity_id, reason, details)
  values ('cash_reopen', v_uid, coalesce((select name from public.profiles where id = v_uid), ''),
          'cash_register', p_id::text, trim(p_reason),
          jsonb_build_object('cashier', v_reg.cashier_name, 'closed_at', v_reg.closed_at,
                             'differential', v_reg.differential));
end; $fn$;

revoke all on function public.open_cash_register(numeric, numeric, text, numeric) from public;
revoke all on function public.update_cash_register_base(uuid, text, numeric) from public;
revoke all on function public.reopen_cash_register(uuid, text) from public;
grant execute on function public.open_cash_register(numeric, numeric, text, numeric) to authenticated;
grant execute on function public.update_cash_register_base(uuid, text, numeric) to authenticated;
grant execute on function public.reopen_cash_register(uuid, text) to authenticated;
