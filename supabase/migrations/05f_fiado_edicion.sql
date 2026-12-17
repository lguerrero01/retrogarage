-- ============================================================
-- Fase 5f — Fiado: editar y eliminar clientes, anular cargos/abonos
-- Correr en Supabase > SQL Editor
--
-- Un cargo o abono nunca se borra: se anula con un movimiento 'reversal'
-- enlazado (una sola vez), que revierte su efecto en el saldo y queda en
-- auditoría con el motivo.
-- ============================================================

alter table public.credit_transactions
  add column if not exists reversal_of uuid references public.credit_transactions(id) on delete set null;

alter table public.credit_transactions drop constraint if exists credit_transactions_type_check;
alter table public.credit_transactions
  add constraint credit_transactions_type_check check (type in ('charge','payment','reversal'));

create unique index if not exists credit_transactions_reversal_once
  on public.credit_transactions(reversal_of) where reversal_of is not null;

-- El saldo solo lo mueven los RPC: desde la tabla se editan nombre, teléfono
-- y límite, y los clientes se borran con delete_credit_customer.
drop policy if exists "credit_cust_all" on public.credit_customers;
drop policy if exists "credit_cust_read" on public.credit_customers;
drop policy if exists "credit_cust_insert" on public.credit_customers;
drop policy if exists "credit_cust_update" on public.credit_customers;
create policy "credit_cust_read" on public.credit_customers
  for select using (public.user_role() in ('admin','cashier','waiter'));
create policy "credit_cust_insert" on public.credit_customers
  for insert with check (public.user_role() in ('admin','cashier','waiter') and balance = 0);
create policy "credit_cust_update" on public.credit_customers
  for update using (public.user_role() in ('admin','cashier','waiter'))
  with check (public.user_role() in ('admin','cashier','waiter'));

revoke update on public.credit_customers from authenticated, anon;
grant update (name, phone, credit_limit) on public.credit_customers to authenticated;

-- Elimina un cliente sin deuda (su historial se va con él).
create or replace function public.delete_credit_customer(p_customer_id uuid)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_c record;
begin
  if public.user_role() not in ('admin','cashier') then raise exception 'Forbidden'; end if;
  select * into v_c from public.credit_customers where id = p_customer_id for update;
  if not found then raise exception 'Cliente no encontrado'; end if;
  if coalesce(v_c.balance, 0) <> 0 then
    raise exception 'El cliente tiene saldo pendiente: cóbralo o anúlalo antes de eliminarlo';
  end if;
  insert into public.audit_log (action, actor_id, actor_name, entity, entity_id, reason, details)
  values ('credit_customer_delete', auth.uid(),
          coalesce((select name from public.profiles where id = auth.uid()), ''),
          'credit_customer', p_customer_id::text, '',
          jsonb_build_object('customer', v_c.name, 'phone', v_c.phone,
                             'movements', (select count(*) from public.credit_transactions where customer_id = p_customer_id)));
  delete from public.credit_customers where id = p_customer_id;
end; $fn$;

-- Anula un cargo o abono: revierte su efecto en el saldo y deja rastro.
create or replace function public.reverse_credit_transaction(p_tx_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $fn$
declare v_tx record; v_name text;
begin
  if public.user_role() not in ('admin','cashier') then raise exception 'Forbidden'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'El motivo es obligatorio'; end if;

  select * into v_tx from public.credit_transactions where id = p_tx_id for update;
  if not found then raise exception 'Movimiento no encontrado'; end if;
  if v_tx.type not in ('charge','payment') then raise exception 'Ese movimiento no se puede anular'; end if;
  if exists (select 1 from public.credit_transactions where reversal_of = p_tx_id) then
    raise exception 'Ese movimiento ya fue anulado';
  end if;

  update public.credit_customers
     set balance = case when v_tx.type = 'charge'
                        then greatest(0, coalesce(balance, 0) - v_tx.amount)
                        else coalesce(balance, 0) + v_tx.amount end
   where id = v_tx.customer_id
  returning name into v_name;

  insert into public.credit_transactions(customer_id, type, amount, note, reversal_of, created_by)
  values (v_tx.customer_id, 'reversal', v_tx.amount,
          'Anula ' || case when v_tx.type = 'charge' then 'cargo' else 'abono' end || ': ' || trim(p_reason),
          p_tx_id, auth.uid());

  insert into public.audit_log (action, actor_id, actor_name, entity, entity_id, reason, details)
  values ('credit_reversal', auth.uid(),
          coalesce((select name from public.profiles where id = auth.uid()), ''),
          'credit_transaction', p_tx_id::text, trim(p_reason),
          jsonb_build_object('customer', coalesce(v_name, ''), 'type', v_tx.type,
                             'amount', v_tx.amount, 'note', v_tx.note, 'created_at', v_tx.created_at));
end; $fn$;

revoke all on function public.delete_credit_customer(uuid) from public;
revoke all on function public.reverse_credit_transaction(uuid, text) from public;
grant execute on function public.delete_credit_customer(uuid) to authenticated;
grant execute on function public.reverse_credit_transaction(uuid, text) to authenticated;
