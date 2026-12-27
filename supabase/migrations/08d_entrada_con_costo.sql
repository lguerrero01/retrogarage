-- ============================================================
-- Fase 8d — Entrada por sabores con lo que se pagó (opcional)
-- Correr en Supabase > SQL Editor ANTES de publicar la app que la usa,
-- y después de 08c.
--
-- Si la entrada trae costo, cada sabor se registra como compra (costo promedio
-- y tabla purchases). Sin costo, todo sigue como en 08c.
-- ============================================================

create or replace function public.inventory_op(
  p_id   uuid,                      -- id de la acción, puesto por la app
  p_kind text,                      -- movement | entries | purchase | production
  p_args jsonb,
  p_at   timestamptz default null   -- hora real si se hizo sin internet
) returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_uid  uuid := auth.uid();
  v_item uuid := (p_args->>'item_id')::uuid;
  v_qty  numeric := (p_args->>'quantity')::numeric;
  v_rows jsonb;
  v_new  jsonb := coalesce(p_args->'new_items', '[]'::jsonb);
  v_line record;
  v_cost numeric := (p_args->>'unit_cost_usd')::numeric;  -- entries: null = no se dijo cuánto costó
begin
  if v_uid is null then raise exception 'Forbidden'; end if;

  -- Reintento de algo que sí se había guardado. Dos a la vez: el segundo espera al primero.
  insert into public.inventory_ops (id, created_by) values (p_id, v_uid) on conflict (id) do nothing;
  if not found then return '[]'::jsonb; end if;

  if p_kind = 'movement' then
    if coalesce(public.user_role(), '') not in ('admin','chef') then raise exception 'Forbidden: chef o admin'; end if;
    -- 'ajuste' fija el stock: en espera pisaría lo que pasó mientras tanto.
    if coalesce(p_args->>'type', '') not in ('entrada','salida') then raise exception 'Tipo de movimiento invalido'; end if;
    if coalesce(v_qty, 0) <= 0 then raise exception 'Cantidad invalida'; end if;
    if not exists (select 1 from public.inventory_items where id = v_item) then
      raise exception 'El insumo ya no existe';
    end if;
    insert into public.inventory_movements (item_id, type, quantity, reason, responsible, created_by)
    values (v_item, p_args->>'type', v_qty, coalesce(p_args->>'reason', ''), coalesce(p_args->>'responsible', ''), v_uid);
  elsif p_kind = 'entries' then
    -- Varios insumos juntos (los sabores que llegaron): si uno falla, no entra ninguno.
    if coalesce(public.user_role(), '') not in ('admin','chef') then raise exception 'Forbidden: chef o admin'; end if;
    if v_cost <= 0 then raise exception 'Costo invalido'; end if;
    if jsonb_array_length(v_new) > 0 and public.user_role() <> 'admin' then
      raise exception 'Forbidden: solo admin crea insumos';
    end if;
    -- Nacen en 0: su cantidad entra abajo como movimiento, para que quede en el historial.
    insert into public.inventory_items (id, name, category, subcategory, unit, quantity, min_quantity, notes, cost, yield_factor)
    select n.id, trim(n.name), coalesce(n.category, ''), coalesce(n.subcategory, ''), coalesce(n.unit, 'unidad'), 0,
           coalesce(n.min_quantity, 0), '', coalesce(n.cost, 0), coalesce(n.yield_factor, 100)
      from jsonb_to_recordset(v_new) as n(id uuid, name text, category text, subcategory text, unit text,
                                          min_quantity numeric, cost numeric, yield_factor numeric);
    for v_line in
      select e.item_id, e.quantity from jsonb_to_recordset(p_args->'entries') as e(item_id uuid, quantity numeric)
      union all
      select n.id, n.quantity from jsonb_to_recordset(v_new) as n(id uuid, quantity numeric) where n.quantity <> 0
    loop
      if coalesce(v_line.quantity, 0) <= 0 then raise exception 'Cantidad invalida'; end if;
      if not exists (select 1 from public.inventory_items where id = v_line.item_id) then
        raise exception 'Un insumo ya no existe';
      end if;
      if v_cost is null then
        insert into public.inventory_movements (item_id, type, quantity, reason, responsible, created_by)
        values (v_line.item_id, 'entrada', v_line.quantity, coalesce(p_args->>'reason', ''), '', v_uid);
      else
        -- Pagada: además actualiza el costo promedio y queda en compras. Lo pagado se reparte por unidad.
        perform public.register_purchase(v_line.item_id, p_args->>'reason', v_line.quantity, v_cost, p_args->>'currency',
                                         round((p_args->>'orig_unit_amount')::numeric * v_line.quantity, 2));
      end if;
    end loop;
  elsif p_kind = 'purchase' then
    perform public.register_purchase(v_item, p_args->>'supplier', v_qty, (p_args->>'unit_cost_usd')::numeric,
                                     p_args->>'currency', (p_args->>'orig_amount')::numeric);
  elsif p_kind = 'production' then
    perform public.produce_batch(v_item, v_qty);
  else
    raise exception 'Accion de inventario invalida';
  end if;

  -- Cómo quedaron los insumos tocados (now() es la hora de esta transacción).
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'quantity', i.quantity, 'cost', i.cost)), '[]'::jsonb)
    into v_rows from public.inventory_items i
   where i.id in (select item_id from public.inventory_movements where created_at = now() and created_by = v_uid);

  if p_at < now() then
    update public.inventory_movements set created_at = p_at where created_at = now() and created_by = v_uid;
    if p_kind = 'purchase' or v_cost is not null then
      update public.purchases set created_at = p_at where created_at = now() and created_by = v_uid;
    end if;
  end if;
  return v_rows;
end; $fn$;

revoke all on function public.inventory_op(uuid, text, jsonb, timestamptz) from public, anon;
grant execute on function public.inventory_op(uuid, text, jsonb, timestamptz) to authenticated;
