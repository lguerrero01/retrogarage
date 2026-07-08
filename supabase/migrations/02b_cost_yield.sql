-- ============================================================
-- Fase 2b — Costo + factor de rendimiento (merma técnica)
-- Correr en Supabase > SQL Editor
-- ============================================================

alter table public.inventory_items
  add column if not exists cost numeric(14,4) not null default 0,           -- costo por unidad (bruto/compra)
  add column if not exists yield_factor numeric(5,2) not null default 100;   -- % de rendimiento (100 = sin merma)

-- El descuento al vender ahora grosea por rendimiento: si la receta usa
-- 150g netos y el rendimiento es 85%, se consumen 150/0.85 = 176g brutos.
create or replace function public.deduct_inventory_on_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  it jsonb; ing jsonb; prod_recipe jsonb; line_qty numeric; y numeric; item_uuid uuid;
begin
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
        values (
          item_uuid,
          'salida',
          line_qty * coalesce((ing->>'qty')::numeric, 0) / (y / 100.0),
          'Venta ' || left(new.id::text, 8),
          new.waiter_id
        );
      exception when others then null; end;
    end loop;
  end loop;
  return new;
end;
$fn$;
