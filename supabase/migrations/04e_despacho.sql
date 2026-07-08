-- ============================================================
-- Fase 4e — Vista de despacho para cajera/admin
-- Correr en Supabase > SQL Editor
--
-- La cajera atiende el delivery (spec: "Cajera vea ... servicio delivery").
-- - approve_payment: ahora admin O cashier (confirmar y enviar a cocina).
-- - set_delivery_open: abre/cierra el canal desde el despacho (admin/cashier).
-- - pp_read: la cajera también puede ver comprobantes de pago.
-- ============================================================

-- Confirmar pago (enviar a cocina): admin o cajera.
create or replace function public.approve_payment(p_order_id uuid)
returns public.orders language plpgsql security definer set search_path = public as $fn$
declare v_order public.orders;
begin
  if public.user_role() not in ('admin','cashier') then raise exception 'NOT_ALLOWED'; end if;
  update public.orders set payment_status = 'approved', status = 'pending', updated_at = now()
   where id = p_order_id and payment_status = 'in-review'
  returning * into v_order;
  if v_order.id is null then raise exception 'ORDER_NOT_IN_REVIEW'; end if;
  return v_order;
end;
$fn$;

-- Rechazar pago: admin o cajera (para que la cajera gestione el delivery).
create or replace function public.reject_payment(p_order_id uuid, p_reason text default '')
returns public.orders language plpgsql security definer set search_path = public as $fn$
declare v_order public.orders;
begin
  if public.user_role() not in ('admin','cashier') then raise exception 'NOT_ALLOWED'; end if;
  update public.orders set payment_status = 'rejected', updated_at = now()
   where id = p_order_id and payment_status in ('in-review','approved')
  returning * into v_order;
  if v_order.id is null then raise exception 'ORDER_NOT_FOUND'; end if;
  return v_order;
end;
$fn$;

-- Abrir/cerrar el canal de delivery (admin o cajera) sin ampliar RLS de config.
create or replace function public.set_delivery_open(p_open boolean)
returns boolean language plpgsql security definer set search_path = public as $fn$
begin
  if public.user_role() not in ('admin','cashier') then raise exception 'NOT_ALLOWED'; end if;
  update public.restaurant_config set delivery_open = coalesce(p_open, true), updated_at = now()
   where id = 'main';
  return coalesce(p_open, true);
end;
$fn$;

revoke all on function public.set_delivery_open(boolean) from public;
grant execute on function public.set_delivery_open(boolean) to authenticated;

-- La cajera también puede leer los comprobantes de pago (bucket privado).
drop policy if exists "pp_read" on storage.objects;
create policy "pp_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-proofs'
         and ((storage.foldername(name))[1] = auth.uid()::text
              or public.user_role() in ('admin','cashier')));
