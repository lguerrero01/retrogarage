-- ============================================================
-- Fase 4 — RESCATE del esquema de Delivery / canal de cliente
-- Correr en Supabase > SQL Editor
--
-- Este archivo versiona objetos que YA existen en producción pero
-- que nunca se habían incluido en supabase/migrations/ (se aplicaron
-- a mano). Todo es idempotente: aplicarlo contra la BD actual es un
-- no-op; sirve para reproducir el esquema en un entorno limpio.
-- Definiciones volcadas 1:1 desde producción con pg_get_functiondef.
-- ============================================================

-- ── Helpers compartidos (usados por delivery y por 05a–d) ────
-- Rol del usuario actual (leído de profiles, security definer).
create or replace function public.user_role()
returns text language sql stable security definer set search_path = public as $fn$
  select role from public.profiles where id = auth.uid();
$fn$;

-- Alias histórico usado por las policies del bucket product-images.
create or replace function public.get_my_role()
returns text language sql stable security definer as $fn$
  select role from public.profiles where id = auth.uid();
$fn$;

-- ¿La tienda está abierta ahora? (según business_hours + timezone).
create or replace function public.is_store_open()
returns boolean language plpgsql stable security definer set search_path = public as $fn$
declare v_hours jsonb; v_tz text; v_dow int; v_hhmm text; v_day jsonb;
begin
  select business_hours, coalesce(timezone,'America/Caracas')
    into v_hours, v_tz from public.restaurant_config where id = 'main';
  if v_hours is null or jsonb_array_length(v_hours) = 0 then return true; end if;
  v_dow := extract(dow from (now() at time zone v_tz))::int;
  v_hhmm := to_char(now() at time zone v_tz, 'HH24:MI');
  select elem into v_day from jsonb_array_elements(v_hours) elem
    where (elem->>'day')::int = v_dow limit 1;
  if v_day is null or coalesce((v_day->>'closed')::boolean, true) then return false; end if;
  return v_hhmm >= (v_day->>'open') and v_hhmm < (v_day->>'close');
end;
$fn$;

grant execute on function public.user_role()    to authenticated, anon;
grant execute on function public.get_my_role()   to authenticated, anon;
grant execute on function public.is_store_open() to authenticated, anon;

-- ── Columnas de delivery en orders ──────────────────────────
alter table public.orders
  add column if not exists order_type        text default 'dine-in-staff',
  add column if not exists customer_user_id  uuid references auth.users(id) on delete set null,
  add column if not exists delivery_address  jsonb,
  add column if not exists delivery_fee      numeric(10,2) default 0,
  add column if not exists payment_method    text default 'none',
  add column if not exists payment_status    text default 'not-required',
  add column if not exists payment_proof_url text,
  add column if not exists payment_reference text;

-- El flujo de cliente crea pedidos en 'awaiting-payment'.
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('awaiting-payment','pending','preparing','ready','completed','cancelled'));

alter table public.orders drop constraint if exists orders_order_type_check;
alter table public.orders add constraint orders_order_type_check
  check (order_type in ('dine-in-staff','dine-in-customer','delivery'));

-- Mismas columnas en el historial (archiveOrder las persiste).
alter table public.orders_history
  add column if not exists order_type        text default 'dine-in-staff',
  add column if not exists customer_user_id  uuid,
  add column if not exists delivery_address  jsonb,
  add column if not exists delivery_fee      numeric(10,2) default 0,
  add column if not exists payment_method    text default 'none',
  add column if not exists payment_status    text default 'not-required',
  add column if not exists payment_proof_url text,
  add column if not exists payment_reference text;

-- ── Direcciones guardadas del cliente ───────────────────────
create table if not exists public.customer_addresses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  label       text not null default '',
  address     text not null,
  reference   text not null default '',
  phone       text not null default '',
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.customer_addresses enable row level security;

-- El dueño gestiona sus direcciones; el staff puede leerlas (para el despacho).
drop policy if exists "addr_owner_all"  on public.customer_addresses;
create policy "addr_owner_all" on public.customer_addresses
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "addr_staff_read" on public.customer_addresses;
create policy "addr_staff_read" on public.customer_addresses
  for select using (public.user_role() = any (array['admin','chef','waiter']));

-- ── Bucket privado de comprobantes de pago ──────────────────
insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do nothing;

-- El cliente sube a su propia carpeta {uid}/...; lee su carpeta o admin.
drop policy if exists "pp_customer_upload" on storage.objects;
create policy "pp_customer_upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "pp_read" on storage.objects;
create policy "pp_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-proofs'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.user_role() = 'admin'));

-- ── RPCs del flujo de cliente (volcadas 1:1 de producción) ──

-- Crea el pedido del cliente (valida rol, tipo y horario en el servidor).
create or replace function public.submit_customer_order(
  p_items jsonb, p_total numeric, p_order_type text, p_customer jsonb,
  p_delivery_address jsonb default null, p_delivery_fee numeric default 0
) returns public.orders language plpgsql security definer set search_path = public as $fn$
declare v_order public.orders; v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if public.user_role() <> 'customer' then raise exception 'NOT_CUSTOMER'; end if;
  if p_order_type not in ('dine-in-customer','delivery') then raise exception 'BAD_ORDER_TYPE'; end if;
  if not public.is_store_open() then raise exception 'STORE_CLOSED'; end if;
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

-- El cliente adjunta su comprobante y el pedido pasa a revisión.
create or replace function public.submit_payment_proof(
  p_order_id uuid, p_proof_url text, p_reference text
) returns public.orders language plpgsql security definer set search_path = public as $fn$
declare v_order public.orders; v_uid uuid := auth.uid();
begin
  update public.orders set payment_proof_url = p_proof_url, payment_reference = p_reference,
         payment_status = 'in-review', updated_at = now()
   where id = p_order_id and customer_user_id = v_uid
     and payment_status in ('pending-proof','rejected')
  returning * into v_order;
  if v_order.id is null then raise exception 'ORDER_NOT_FOUND_OR_NOT_ALLOWED'; end if;
  return v_order;
end;
$fn$;

-- El admin aprueba el pago: el pedido entra a cocina.
create or replace function public.approve_payment(p_order_id uuid)
returns public.orders language plpgsql security definer set search_path = public as $fn$
declare v_order public.orders;
begin
  if public.user_role() <> 'admin' then raise exception 'NOT_ADMIN'; end if;
  update public.orders set payment_status = 'approved', status = 'pending', updated_at = now()
   where id = p_order_id and payment_status = 'in-review'
  returning * into v_order;
  if v_order.id is null then raise exception 'ORDER_NOT_IN_REVIEW'; end if;
  return v_order;
end;
$fn$;

-- El admin rechaza el pago: el cliente puede reenviar comprobante.
create or replace function public.reject_payment(p_order_id uuid, p_reason text default '')
returns public.orders language plpgsql security definer set search_path = public as $fn$
declare v_order public.orders;
begin
  if public.user_role() <> 'admin' then raise exception 'NOT_ADMIN'; end if;
  update public.orders set payment_status = 'rejected', updated_at = now()
   where id = p_order_id and payment_status in ('in-review','approved')
  returning * into v_order;
  if v_order.id is null then raise exception 'ORDER_NOT_FOUND'; end if;
  return v_order;
end;
$fn$;

revoke all on function public.submit_customer_order(jsonb,numeric,text,jsonb,jsonb,numeric) from public;
revoke all on function public.submit_payment_proof(uuid,text,text)                          from public;
revoke all on function public.approve_payment(uuid)                                         from public;
revoke all on function public.reject_payment(uuid,text)                                     from public;
grant execute on function public.submit_customer_order(jsonb,numeric,text,jsonb,jsonb,numeric) to authenticated;
grant execute on function public.submit_payment_proof(uuid,text,text)                          to authenticated;
grant execute on function public.approve_payment(uuid)                                         to authenticated;
grant execute on function public.reject_payment(uuid,text)                                     to authenticated;
