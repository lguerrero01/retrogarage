-- ============================================================
-- Fase 4a — Cierre/apertura manual del canal de delivery
-- Correr en Supabase > SQL Editor
--
-- Permite al admin/caja "cerrar" el delivery (para cuando el local
-- está full en salón o fuera de servicio) sin bloquear el resto.
-- ============================================================

alter table public.restaurant_config
  add column if not exists delivery_open boolean not null default true;

-- submit_customer_order: además de horario, si el pedido es delivery
-- y el canal está cerrado, rechaza con DELIVERY_CLOSED.
create or replace function public.submit_customer_order(
  p_items jsonb, p_total numeric, p_order_type text, p_customer jsonb,
  p_delivery_address jsonb default null, p_delivery_fee numeric default 0
) returns public.orders language plpgsql security definer set search_path = public as $fn$
declare v_order public.orders; v_uid uuid := auth.uid(); v_delivery_open boolean;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if public.user_role() <> 'customer' then raise exception 'NOT_CUSTOMER'; end if;
  if p_order_type not in ('dine-in-customer','delivery') then raise exception 'BAD_ORDER_TYPE'; end if;
  if not public.is_store_open() then raise exception 'STORE_CLOSED'; end if;
  if p_order_type = 'delivery' then
    select coalesce(delivery_open, true) into v_delivery_open
      from public.restaurant_config where id = 'main';
    if not coalesce(v_delivery_open, true) then raise exception 'DELIVERY_CLOSED'; end if;
  end if;
  insert into public.orders (
    waiter_id, table_number, items, total, status, customer_preferences,
    order_type, customer_user_id, delivery_address, delivery_fee, payment_method, payment_status
  ) values (
    null, 0, p_items, p_total, 'awaiting-payment', p_customer,
    p_order_type, v_uid, p_delivery_address, coalesce(p_delivery_fee,0), 'pago-movil', 'pending-proof'
  ) returning * into v_order;
  return v_order;
end;
$fn$;
