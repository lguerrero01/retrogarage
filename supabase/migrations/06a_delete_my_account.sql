-- 06a · Borrado de cuenta iniciado por el propio usuario
--
-- Google Play exige una vía de borrado para las apps que permiten registrarse.
-- La ficha enlaza https://lguerrero01.github.io/retro-garage-landing/eliminar-cuenta.html
-- y esa página promete, literalmente:
--   · se eliminan credenciales, nombre, teléfono y direcciones;
--   · el historial de pedidos y los registros contables se ANONIMIZAN y se
--     conservan 5 años por obligaciones fiscales.
-- Esta migración implementa exactamente eso. Hasta ahora sólo existía
-- admin_delete_customer(), que exige rol admin y no anonimiza nada.

-- ── El dueño puede borrar sus propios comprobantes de pago ──
-- El bucket sólo tenía policies de INSERT y SELECT: el cliente podía subir su
-- comprobante y verlo, pero no borrarlo. Sin esto los archivos sobreviven a la
-- cuenta.
drop policy if exists "pp_owner_delete" on storage.objects;
create policy "pp_owner_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'payment-proofs'
         and (storage.foldername(name))[1] = auth.uid()::text);

-- ── RPC de borrado ──────────────────────────────────────────
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_role text;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select pr.role into v_role from public.profiles pr where pr.id = v_uid;
  if v_role is null then
    raise exception 'User not found';
  end if;

  -- Sólo clientes. Al personal lo da de baja un admin: si una cajera se
  -- borrase a sí misma dejaría su caja abierta y sus pagos huérfanos.
  if v_role <> 'customer' then
    raise exception 'Only customer accounts can be deleted by their owner';
  end if;

  -- 1. Anonimizar los pedidos. Se conservan importe, items y fecha (contabilidad);
  --    se van el vínculo con la persona, su nombre/teléfono/notas y la dirección.
  --    payment_reference se mantiene: es el número de operación bancaria que el
  --    negocio necesita para cuadrar la caja, y por sí solo no identifica a nadie.
  update public.orders
     set customer_user_id     = null,
         customer_preferences = null,
         delivery_address     = null,
         payment_proof_url    = null
   where customer_user_id = v_uid;

  update public.orders_history
     set customer_user_id     = null,
         customer_preferences = null,
         delivery_address     = null,
         payment_proof_url    = null
   where customer_user_id = v_uid;

  -- 2. Los comprobantes de pago NO se pueden borrar desde aquí: Supabase
  --    rechaza el DELETE directo sobre storage.objects incluso en una función
  --    security definer ("Direct deletion from storage tables is not allowed.
  --    Use the Storage API instead", SQLSTATE 42501) y eso abortaba toda la
  --    transacción. Los borra el cliente con la API de storage justo antes de
  --    llamar a esta función, apoyándose en la policy pp_owner_delete de abajo.

  -- 3. Direcciones guardadas. El cascade de auth.users también las borraría,
  --    pero se deja explícito para que el borrado se lea completo aquí.
  delete from public.customer_addresses where user_id = v_uid;

  -- 4. Suscripciones push. La tabla se creó a mano en producción y no está
  --    versionada en el repo, así que se limpia sólo si existe.
  if to_regclass('public.push_subscriptions') is not null then
    execute 'delete from public.push_subscriptions where user_id = $1' using v_uid;
  end if;

  -- 5. La cuenta. Cascade a profiles.
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
