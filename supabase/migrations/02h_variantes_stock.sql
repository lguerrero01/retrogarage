-- ============================================================
-- Fase 2h — Variantes con stock propio (sabor de refresco, modelo de sticker…)
-- Correr en Supabase > SQL Editor
--
-- Una opción de modificador puede llevar su propia receta:
--   modifier_groups[].options[].recipe = [{ itemId, itemName, qty, unit }]
-- Ej. "Refresco 1lt" con grupo obligatorio "Sabor": Chinotto / Coca-Cola /
-- Frescolita, cada una ligada a su insumo. Al vender se descuenta la receta
-- del producto (si tiene) más la de cada opción elegida.
-- La orden guarda la selección como items[].selectedModifiers[] = {group, option}
-- (nombres), así que la opción se busca por nombre de grupo y de opción.
-- ============================================================

create or replace function public.deduct_inventory_on_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  it jsonb; ing jsonb; prod_recipe jsonb; prod_groups jsonb; opt_recipe jsonb;
  line_qty numeric; y numeric; item_uuid uuid; pack jsonb;
begin
  for it in select value from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) as t(value) loop
    line_qty := coalesce((it->>'quantity')::numeric, 1);
    begin
      select recipe, modifier_groups into prod_recipe, prod_groups
        from public.products where id = (it->>'id')::uuid;
      -- Recetas de las opciones elegidas (variantes)
      select coalesce(jsonb_agg(r.value), '[]'::jsonb) into opt_recipe
        from jsonb_array_elements(case when jsonb_typeof(it->'selectedModifiers') = 'array'
                                       then it->'selectedModifiers' else '[]'::jsonb end) sm,
             jsonb_array_elements(coalesce(prod_groups, '[]'::jsonb)) g,
             jsonb_array_elements(g.value->'options') o,
             jsonb_array_elements(case when jsonb_typeof(o.value->'recipe') = 'array'
                                       then o.value->'recipe' else '[]'::jsonb end) r
       where g.value->>'name' = sm.value->>'group' and o.value->>'name' = sm.value->>'option';
    exception when others then prod_recipe := null; opt_recipe := null; end;

    -- Receta base del producto + la de cada variante elegida
    for ing in select value from jsonb_array_elements(coalesce(prod_recipe, '[]'::jsonb)
                                                      || coalesce(opt_recipe, '[]'::jsonb)) as r(value) loop
      begin
        item_uuid := (ing->>'itemId')::uuid;
        select yield_factor into y from public.inventory_items where id = item_uuid;
        y := coalesce(nullif(y, 0), 100);
        insert into public.inventory_movements(item_id, type, quantity, reason, created_by)
        values (item_uuid, 'salida', line_qty * coalesce((ing->>'qty')::numeric, 0) / (y / 100.0),
                'Venta ' || left(new.id::text, 8), new.waiter_id);
      exception when others then null; end;
    end loop;
  end loop;

  -- Empaque para pedidos "para llevar" (delivery)
  if new.order_type = 'delivery' then
    begin
      select packaging into pack from public.restaurant_config where id = 'main';
    exception when others then pack := null; end;
    if pack is not null then
      for ing in select value from jsonb_array_elements(pack) as p(value) loop
        begin
          item_uuid := (ing->>'itemId')::uuid;
          select yield_factor into y from public.inventory_items where id = item_uuid;
          y := coalesce(nullif(y, 0), 100);
          insert into public.inventory_movements(item_id, type, quantity, reason, created_by)
          values (item_uuid, 'salida', coalesce((ing->>'qty')::numeric, 0) / (y / 100.0),
                  'Packaging ' || left(new.id::text, 8), new.waiter_id);
        exception when others then null; end;
      end loop;
    end if;
  end if;

  return new;
end;
$fn$;
