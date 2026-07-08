-- ============================================================
-- Fase 5d — Cuentas del negocio (tesorería: banco/efectivo/divisas)
-- Correr en Supabase > SQL Editor
-- ============================================================
-- Libro manual de cuentas de dinero del negocio. Movimientos:
-- depósito / retiro / gasto / transferencia (solo entre misma moneda).

create table if not exists public.business_accounts (
  id         uuid primary key default gen_random_uuid(),
  name       text not null default '',
  kind       text not null default 'other' check (kind in ('bank','cash','mobile','other')),
  currency   text not null default 'USD'   check (currency in ('USD','BS')),
  balance    numeric(14,2) not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.account_transactions (
  id             uuid primary key default gen_random_uuid(),
  account_id     uuid references public.business_accounts(id) on delete cascade,
  type           text not null check (type in ('deposit','withdrawal','expense','transfer_in','transfer_out')),
  amount         numeric(14,2) not null default 0,   -- siempre positivo; el signo lo da el tipo
  note           text not null default '',
  counterpart_id uuid references public.business_accounts(id) on delete set null,  -- otra cuenta en transferencias
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now()
);

alter table public.business_accounts   enable row level security;
alter table public.account_transactions enable row level security;

-- Solo admin (dueño del negocio)
drop policy if exists "biz_acc_all" on public.business_accounts;
create policy "biz_acc_all" on public.business_accounts
  for all using (public.user_role() = 'admin')
  with check (public.user_role() = 'admin');

drop policy if exists "acc_tx_read" on public.account_transactions;
create policy "acc_tx_read" on public.account_transactions
  for select using (public.user_role() = 'admin');

-- ── Movimiento simple: depósito / retiro / gasto ────────────
create or replace function public.account_move(p_account_id uuid, p_type text, p_amount numeric, p_note text)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_acc record;
begin
  if public.user_role() <> 'admin' then raise exception 'Forbidden'; end if;
  if p_type not in ('deposit','withdrawal','expense') then raise exception 'Tipo invalido'; end if;
  if coalesce(p_amount,0) <= 0 then raise exception 'Monto invalido'; end if;

  select * into v_acc from public.business_accounts where id = p_account_id;
  if not found then raise exception 'Cuenta no encontrada'; end if;

  if p_type in ('withdrawal','expense') and p_amount > v_acc.balance then
    raise exception 'Saldo insuficiente';
  end if;

  update public.business_accounts
     set balance = balance + (case when p_type = 'deposit' then p_amount else -p_amount end)
   where id = p_account_id;

  insert into public.account_transactions(account_id, type, amount, note, created_by)
  values (p_account_id, p_type, p_amount, coalesce(p_note,''), auth.uid());
end; $fn$;

-- ── Transferencia entre cuentas (misma moneda) ──────────────
create or replace function public.account_transfer(p_from uuid, p_to uuid, p_amount numeric, p_note text)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_from record; v_to record;
begin
  if public.user_role() <> 'admin' then raise exception 'Forbidden'; end if;
  if coalesce(p_amount,0) <= 0 then raise exception 'Monto invalido'; end if;
  if p_from = p_to then raise exception 'Cuentas iguales'; end if;

  select * into v_from from public.business_accounts where id = p_from;
  if not found then raise exception 'Cuenta origen no encontrada'; end if;
  select * into v_to from public.business_accounts where id = p_to;
  if not found then raise exception 'Cuenta destino no encontrada'; end if;

  if v_from.currency <> v_to.currency then
    raise exception 'Las cuentas deben tener la misma moneda';
  end if;
  if p_amount > v_from.balance then raise exception 'Saldo insuficiente'; end if;

  update public.business_accounts set balance = balance - p_amount where id = p_from;
  update public.business_accounts set balance = balance + p_amount where id = p_to;

  insert into public.account_transactions(account_id, type, amount, note, counterpart_id, created_by)
  values (p_from, 'transfer_out', p_amount, coalesce(p_note,''), p_to, auth.uid());
  insert into public.account_transactions(account_id, type, amount, note, counterpart_id, created_by)
  values (p_to, 'transfer_in', p_amount, coalesce(p_note,''), p_from, auth.uid());
end; $fn$;

revoke all on function public.account_move(uuid, text, numeric, text) from public;
revoke all on function public.account_transfer(uuid, uuid, numeric, text) from public;
grant execute on function public.account_move(uuid, text, numeric, text) to authenticated;
grant execute on function public.account_transfer(uuid, uuid, numeric, text) to authenticated;
