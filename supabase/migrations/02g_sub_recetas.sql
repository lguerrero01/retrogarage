-- ============================================================
-- Fase 2g — Sub-recetas (preparaciones: cebolla caramelizada, salsas…)
-- Correr en Supabase > SQL Editor
--
-- Un insumo con receta es una preparación: se produce por lotes a partir de
-- otros insumos. Al venderse se descuenta como cualquier insumo; su stock
-- solo sube al producir un lote, que a la vez descuenta sus ingredientes.
-- ============================================================

-- Receta por lote: [{ itemId, itemName, qty, unit }] (cantidades netas)
alter table public.inventory_items
  add column if not exists recipe jsonb not null default '[]',
  add column if not exists batch_yield numeric(14,4) not null default 1;  -- cuánto rinde un lote, en la unidad del ítem

-- Produce p_quantity de una preparación: descuenta los ingredientes en bruto
-- (según su rendimiento, igual que una venta), ingresa lo producido y fija el
-- costo unitario con el costo de los ingredientes. Devuelve ese costo.
create or replace function public.produce_batch(p_item_id uuid, p_quantity numeric)
returns numeric
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_item record;
  v_factor numeric;
  v_total numeric := 0;
  v_unit_cost numeric;
  ing jsonb;
  v_ing record;
  v_gross numeric;
begin
  select role into v_role from public.profiles where id = v_uid;
  if v_role is null or v_role not in ('chef','admin') then
    raise exception 'Forbidden: chef o admin';
  end if;
  if coalesce(p_quantity, 0) <= 0 then
    raise exception 'Cantidad invalida';
  end if;

  select id, name, recipe, batch_yield into v_item
    from public.inventory_items where id = p_item_id for update;
  if not found then raise exception 'Item not found'; end if;
  if jsonb_array_length(coalesce(v_item.recipe, '[]'::jsonb)) = 0 then
    raise exception 'El ítem no tiene receta';
  end if;

  v_factor := p_quantity / coalesce(nullif(v_item.batch_yield, 0), 1);

  for ing in select value from jsonb_array_elements(v_item.recipe) as r(value) loop
    select id, cost, yield_factor into v_ing
      from public.inventory_items where id = (ing->>'itemId')::uuid;
    if not found or v_ing.id = p_item_id then continue; end if;

    v_gross := coalesce((ing->>'qty')::numeric, 0) * v_factor
               / (coalesce(nullif(v_ing.yield_factor, 0), 100) / 100.0);
    if v_gross <= 0 then continue; end if;

    v_total := v_total + v_gross * coalesce(v_ing.cost, 0);

    insert into public.inventory_movements(item_id, type, quantity, reason, created_by)
    values (v_ing.id, 'salida', v_gross, 'Producción ' || v_item.name, v_uid);
  end loop;

  v_unit_cost := round(v_total / p_quantity, 4);
  update public.inventory_items set cost = v_unit_cost where id = p_item_id;

  insert into public.inventory_movements(item_id, type, quantity, reason, created_by)
  values (p_item_id, 'entrada', p_quantity, 'Producción lote', v_uid);

  return v_unit_cost;
end;
$fn$;

revoke all on function public.produce_batch(uuid, numeric) from public;
grant execute on function public.produce_batch(uuid, numeric) to authenticated;

-- Las salidas de una producción tampoco son mermas: no se "deshacen".
create or replace function public.audit_merma_reversal()
returns trigger
language plpgsql security definer set search_path = public as $fn$
declare v_orig record; v_item text;
begin
  if new.reversal_of is null then return new; end if;
  select * into v_orig from public.inventory_movements where id = new.reversal_of;
  if v_orig.type is distinct from 'salida' or v_orig.item_id is distinct from new.item_id
     or new.type <> 'entrada' or new.quantity <> v_orig.quantity then
    raise exception 'La reversa no coincide con la merma original';
  end if;
  -- Las salidas de una venta (02a/02b/02e) o de una producción (02g) no son mermas
  if v_orig.reason ~ '^(Venta|Packaging|Producción) ' then
    raise exception 'Esa salida no es una merma y no se puede deshacer';
  end if;
  select name into v_item from public.inventory_items where id = new.item_id;
  insert into public.audit_log (action, actor_id, actor_name, entity, entity_id, reason, details)
  values ('merma_reversal', auth.uid(),
          coalesce((select name from public.profiles where id = auth.uid()), ''),
          'inventory_movement', new.reversal_of::text, coalesce(v_orig.reason, ''),
          jsonb_build_object('item', coalesce(v_item, ''), 'quantity', v_orig.quantity,
                             'responsible', coalesce(v_orig.responsible, '')));
  return new;
end $fn$;
