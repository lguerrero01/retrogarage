-- ============================================================
-- Fase 2a — Recetario + descuento automático de inventario
-- Correr en Supabase > SQL Editor
-- ============================================================

-- Receta del producto: [{ itemId, itemName, qty }] (consumo por unidad vendida)
alter table public.products
  add column if not exists recipe jsonb not null default '[]';

-- Descuenta el inventario según la receta cada vez que se inserta una orden (venta).
-- security definer para poder insertar movimientos sin importar el rol del mesero.
create or replace function public.deduct_inventory_on_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
declare
  it          jsonb;
  ing         jsonb;
  prod_recipe jsonb;
  line_qty    numeric;
begin
  for it in select value from jsonb_array_elements(coalesce(new.items, '[]'::jsonb)) as t(value) loop
    line_qty := coalesce((it->>'quantity')::numeric, 1);
    begin
      select recipe into prod_recipe from public.products where id = (it->>'id')::uuid;
    exception when others then
      prod_recipe := null;
    end;
    if prod_recipe is null then continue; end if;

    for ing in select value from jsonb_array_elements(prod_recipe) as r(value) loop
      begin
        insert into public.inventory_movements(item_id, type, quantity, reason, created_by)
        values (
          (ing->>'itemId')::uuid,
          'salida',
          line_qty * coalesce((ing->>'qty')::numeric, 0),
          'Venta ' || left(new.id::text, 8),
          new.waiter_id
        );
      exception when others then
        -- ignora ingredientes con id inválido; no bloquea la venta
        null;
      end;
    end loop;
  end loop;
  return new;
end;
$fn$;

drop trigger if exists trg_deduct_inventory on public.orders;
create trigger trg_deduct_inventory
  after insert on public.orders
  for each row execute procedure public.deduct_inventory_on_order();
