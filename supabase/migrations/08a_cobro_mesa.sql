-- ============================================================
-- Fase 8a — Cobrar una mesa en un solo paso
-- Correr en Supabase > SQL Editor ANTES de publicar la app que la usa.
--
-- Antes la app guardaba el cobro, archivaba cada pedido, cerraba la cuenta y
-- liberaba la mesa por separado: si se cortaba a mitad, quedaba a medias. Aquí
-- va todo o nada, y además:
--  · el id del cobro lo pone la app: reintentar no cobra dos veces;
--  · si otro equipo ya cobró la mesa, se rechaza;
--  · si entraron pedidos que quien cobró no vio, la cuenta sigue abierta con ellos;
--  · el cajero puede cobrar (por RLS no puede insertar en payments);
--  · a fiado, la deuda del cliente se carga en el mismo paso: si algo falla, no queda.
-- ============================================================

create or replace function public.settle_session(
  p_id         uuid,           -- id del cobro, puesto por la app
  p_session_id uuid,
  p_order_ids  uuid[],         -- pedidos incluidos en el cobro
  p_payment    jsonb,          -- table_label, subtotal, discount, discount_reason, tip, exchange_rate, methods
  p_at         timestamptz default null   -- hora real si se cobró sin internet
) returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_uid uuid := auth.uid();
  v_role text; v_name text;
  v_session record;
  v_ids uuid[];
  v_found int; v_sum numeric; v_subtotal numeric; v_discount numeric; v_tip numeric; v_total numeric;
  v_methods jsonb := coalesce(p_payment->'methods', '[]'::jsonb);
  v_at timestamptz := least(coalesce(p_at, now()), now());
  v_closed boolean;
begin
  select role, name into v_role, v_name from public.profiles where id = v_uid;
  if v_role is null or v_role not in ('admin','cashier','waiter','chef') then
    raise exception 'No tienes permiso para cobrar';
  end if;

  -- Bloquea la cuenta: dos cobros a la vez pasan de a uno.
  select * into v_session from public.table_sessions where id = p_session_id for update;
  if not found then raise exception 'La cuenta de la mesa no existe'; end if;

  -- Reintento de un cobro que sí se había guardado.
  if exists (select 1 from public.payments where id = p_id and session_id = p_session_id) then
    return jsonb_build_object('closed', v_session.status = 'closed');
  end if;
  if v_session.status = 'closed' then
    raise exception 'La mesa ya se cobró o se cerró en otro equipo';
  end if;

  -- Los pedidos cobrados deben seguir en la cuenta (cocina pudo haberlos completado ya).
  select array_agg(distinct x) into v_ids from unnest(p_order_ids) x;
  if v_ids is null then raise exception 'El cobro no tiene pedidos'; end if;
  select count(*), coalesce(sum(total), 0) into v_found, v_sum from (
    select total from public.orders
      where id = any(v_ids) and session_id = p_session_id and status <> 'cancelled'
    union all
    select total from public.orders_history h
      where id = any(v_ids) and session_id = p_session_id and status = 'completed'
        and not exists (select 1 from public.orders o where o.id = h.id)
  ) t;
  v_subtotal := round((p_payment->>'subtotal')::numeric, 2);
  if v_found <> cardinality(v_ids) or abs(v_sum - v_subtotal) > 0.01 then
    raise exception 'Los pedidos de la mesa cambiaron desde que se cobró';
  end if;

  v_discount := round(coalesce((p_payment->>'discount')::numeric, 0), 2);
  v_tip      := round(coalesce((p_payment->>'tip')::numeric, 0), 2);
  v_total    := v_subtotal - v_discount + v_tip;

  -- Fiado: todo el total va a la cuenta del cliente (valida rol, cliente y límite).
  if v_methods @> '[{"method":"credit"}]' then
    if jsonb_array_length(v_methods) <> 1 then raise exception 'El fiado no se combina con otros pagos'; end if;
    perform public.charge_to_account((v_methods->0->>'customerId')::uuid, v_total,
                                     coalesce(p_payment->>'table_label', '') || ' · fiado', p_session_id);
  end if;

  -- Si el turno de esa hora ya se cerró, el cobro cuenta ahora: un cierre hecho no cambia.
  if exists (select 1 from public.cash_registers where status = 'closed' and v_at between opened_at and closed_at)
     and not exists (select 1 from public.cash_registers where status = 'open' and opened_at <= v_at) then
    v_at := now();
  end if;

  insert into public.payments (id, session_id, table_label, waiter_id, waiter_name, subtotal, discount,
                               discount_reason, tip, total, exchange_rate, methods, created_at)
  values (p_id, p_session_id, coalesce(p_payment->>'table_label', ''), v_uid, coalesce(v_name, ''),
          v_subtotal, v_discount, coalesce(p_payment->>'discount_reason', ''), v_tip,
          v_total, coalesce((p_payment->>'exchange_rate')::numeric, 0),
          v_methods, v_at);

  insert into public.orders_history (id, waiter_id, table_number, items, total, status, customer_preferences,
         created_at, archived_at, order_type, customer_user_id, delivery_address, delivery_fee,
         payment_method, payment_status, payment_proof_url, payment_reference, session_id, table_id)
  select id, waiter_id, table_number, items, total, 'completed', customer_preferences,
         created_at, v_at, order_type, customer_user_id, delivery_address, delivery_fee,
         payment_method, payment_status, payment_proof_url, payment_reference, session_id, table_id
    from public.orders where id = any(v_ids) and session_id = p_session_id
  on conflict (id) do nothing;
  delete from public.orders where id = any(v_ids) and session_id = p_session_id;

  v_closed := not exists (select 1 from public.orders where session_id = p_session_id and status <> 'cancelled');
  if v_closed then
    update public.table_sessions set status = 'closed', closed_at = v_at, total = v_subtotal where id = p_session_id;
    update public.restaurant_tables set status = 'dirty' where id = v_session.table_id;
  end if;
  return jsonb_build_object('closed', v_closed);
end; $fn$;

revoke all on function public.settle_session(uuid, uuid, uuid[], jsonb, timestamptz) from public, anon;
grant execute on function public.settle_session(uuid, uuid, uuid[], jsonb, timestamptz) to authenticated;

-- settle_session busca los pedidos por cuenta.
create index if not exists orders_session_id_idx on public.orders (session_id);

-- El único equipo que puede cobrar sin internet: dos equipos sin red podrían
-- cobrar la misma mesa. Es un id al azar que genera cada equipo.
alter table public.restaurant_config
  add column if not exists cash_device text not null default '';
