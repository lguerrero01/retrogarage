-- ============================================================
-- Fase 5b — Fiado / Crédito de clientes + cuentas por cobrar
-- Correr en Supabase > SQL Editor
-- ============================================================

create table if not exists public.credit_customers (
  id           uuid primary key default gen_random_uuid(),
  name         text not null default '',
  phone        text not null default '',
  credit_limit numeric(12,2) not null default 0,   -- 0 = sin limite
  balance      numeric(12,2) not null default 0,   -- lo que debe (USD)
  created_at   timestamptz not null default now()
);

create table if not exists public.credit_transactions (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid references public.credit_customers(id) on delete cascade,
  type        text not null check (type in ('charge','payment')),
  amount      numeric(12,2) not null default 0,
  note        text not null default '',
  session_id  uuid,
  created_by  uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

alter table public.credit_customers enable row level security;
alter table public.credit_transactions enable row level security;

drop policy if exists "credit_cust_all" on public.credit_customers;
create policy "credit_cust_all" on public.credit_customers
  for all using (public.user_role() in ('admin','cashier','waiter'))
  with check (public.user_role() in ('admin','cashier','waiter'));

drop policy if exists "credit_tx_read" on public.credit_transactions;
create policy "credit_tx_read" on public.credit_transactions
  for select using (public.user_role() in ('admin','cashier','waiter'));

-- Cargar a la cuenta (fiado): valida el limite, sube el saldo y registra.
create or replace function public.charge_to_account(p_customer_id uuid, p_amount numeric, p_note text, p_session_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_role text; v_limit numeric; v_bal numeric;
begin
  if public.user_role() not in ('admin','cashier','waiter') then raise exception 'Forbidden'; end if;
  if coalesce(p_amount,0) <= 0 then raise exception 'Monto invalido'; end if;
  select credit_limit, balance into v_limit, v_bal from public.credit_customers where id = p_customer_id;
  if not found then raise exception 'Cliente no encontrado'; end if;
  if coalesce(v_limit,0) > 0 and (coalesce(v_bal,0) + p_amount) > v_limit then
    raise exception 'Excede el limite de credito';
  end if;
  update public.credit_customers set balance = coalesce(balance,0) + p_amount where id = p_customer_id;
  insert into public.credit_transactions(customer_id, type, amount, note, session_id, created_by)
  values (p_customer_id, 'charge', p_amount, coalesce(p_note,''), p_session_id, auth.uid());
end; $fn$;

-- Registrar un abono (pago del cliente): baja el saldo.
create or replace function public.register_credit_payment(p_customer_id uuid, p_amount numeric, p_note text)
returns void language plpgsql security definer set search_path = public as $fn$
begin
  if public.user_role() not in ('admin','cashier') then raise exception 'Forbidden'; end if;
  if coalesce(p_amount,0) <= 0 then raise exception 'Monto invalido'; end if;
  update public.credit_customers set balance = greatest(0, coalesce(balance,0) - p_amount) where id = p_customer_id;
  insert into public.credit_transactions(customer_id, type, amount, note, created_by)
  values (p_customer_id, 'payment', p_amount, coalesce(p_note,''), auth.uid());
end; $fn$;

revoke all on function public.charge_to_account(uuid, numeric, text, uuid) from public;
revoke all on function public.register_credit_payment(uuid, numeric, text) from public;
grant execute on function public.charge_to_account(uuid, numeric, text, uuid) to authenticated;
grant execute on function public.register_credit_payment(uuid, numeric, text) to authenticated;
