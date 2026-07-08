-- ============================================================
-- Fase 2c — Compras / proveedores + costo promedio ponderado
-- Correr en Supabase > SQL Editor
-- ============================================================

create table if not exists public.purchases (
  id            uuid primary key default gen_random_uuid(),
  item_id       uuid references public.inventory_items(id) on delete set null,
  item_name     text not null default '',
  supplier      text not null default '',
  quantity      numeric(14,4) not null default 0,
  unit_cost_usd numeric(14,4) not null default 0,   -- costo unitario en USD
  total_usd     numeric(14,2) not null default 0,
  currency      text not null default 'usd',        -- 'usd' | 'bs'
  orig_amount   numeric(14,2) not null default 0,   -- total en la moneda original
  account_id    uuid,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);

alter table public.purchases enable row level security;

drop policy if exists "purchases_read" on public.purchases;
create policy "purchases_read" on public.purchases
  for select using (exists (select 1 from public.profiles where id = auth.uid() and role in ('chef','admin')));

-- Registra una compra: actualiza el costo promedio ponderado, ingresa la
-- mercancía (movimiento entrada) y guarda el registro. security definer para
-- poder tocar inventario/movimientos sin importar el rol.
create or replace function public.register_purchase(
  p_item_id uuid,
  p_supplier text,
  p_quantity numeric,
  p_unit_cost_usd numeric,
  p_currency text,
  p_orig_amount numeric
) returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_role text; v_uid uuid; v_qty numeric; v_cost numeric; v_new_cost numeric; v_name text;
begin
  v_uid := auth.uid();
  select role into v_role from public.profiles where id = v_uid;
  if v_role is null or v_role not in ('waiter','chef','admin') then
    raise exception 'Forbidden: staff role required';
  end if;
  if coalesce(p_quantity, 0) <= 0 then
    raise exception 'Cantidad invalida';
  end if;

  select quantity, cost, name into v_qty, v_cost, v_name from public.inventory_items where id = p_item_id;
  if not found then raise exception 'Item not found'; end if;

  -- Costo promedio ponderado por cantidad (bruto)
  v_new_cost := (coalesce(v_qty, 0) * coalesce(v_cost, 0) + p_quantity * coalesce(p_unit_cost_usd, 0))
                / nullif(coalesce(v_qty, 0) + p_quantity, 0);

  update public.inventory_items set cost = round(v_new_cost, 4) where id = p_item_id;

  -- Ingreso de mercancía (un trigger incrementa la cantidad)
  insert into public.inventory_movements(item_id, type, quantity, reason, created_by)
  values (p_item_id, 'entrada', p_quantity,
          'Compra' || case when coalesce(p_supplier,'') <> '' then ' · ' || p_supplier else '' end, v_uid);

  insert into public.purchases(item_id, item_name, supplier, quantity, unit_cost_usd, total_usd, currency, orig_amount, created_by)
  values (p_item_id, v_name, coalesce(p_supplier,''), p_quantity, coalesce(p_unit_cost_usd,0),
          round(p_quantity * coalesce(p_unit_cost_usd,0), 2), coalesce(p_currency,'usd'), coalesce(p_orig_amount,0), v_uid);
end;
$fn$;

revoke all on function public.register_purchase(uuid, text, numeric, numeric, text, numeric) from public;
grant execute on function public.register_purchase(uuid, text, numeric, numeric, text, numeric) to authenticated;
