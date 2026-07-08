-- ============================================================
-- Fase 2e — Insumos indirectos (packaging) para delivery/pickup
-- Correr en Supabase > SQL Editor
-- ============================================================

-- Empaque que se descuenta por pedido "para llevar": [{itemId, itemName, qty}]
alter table public.restaurant_config
  add column if not exists packaging jsonb not null default '[]';

-- Extiende el descuento: además de la receta, si el pedido es delivery
-- descuenta el empaque configurado (bolsa, servilletas, envases...).
create or replace function public.deduct_inventory_on_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  it jsonb; ing jsonb; prod_recipe jsonb; line_qty numeric; y numeric; item_uuid uuid; pack jsonb;
begin
  -- Receta de cada producto vendido
  for it in select value from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) as t(value) loop
    line_qty := coalesce((it->>'quantity')::numeric, 1);
    begin
      select recipe into prod_recipe from public.products where id = (it->>'id')::uuid;
    exception when others then prod_recipe := null; end;
    if prod_recipe is null then continue; end if;
    for ing in select value from jsonb_array_elements(prod_recipe) as r(value) loop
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
