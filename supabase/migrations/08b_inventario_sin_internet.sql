-- ============================================================
-- Fase 8b — Inventario cuando se corta internet
-- Correr en Supabase > SQL Editor ANTES de publicar la app que la usa.
--
-- Entradas, mermas, compras y producción pasan por la cola de envíos de la app.
-- Si se corta la conexión, la app reintenta sin saber si el primero llegó: el id
-- lo pone la app y aquí se anota, así un reintento no suma ni descuenta dos veces.
-- ============================================================

create table if not exists public.inventory_ops (
  id         uuid primary key,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
-- Sin policies a propósito: solo la toca la función de abajo.
alter table public.inventory_ops enable row level security;

-- inventory_op y el historial buscan por fecha.
create index if not exists inventory_movements_created_at_idx on public.inventory_movements (created_at);

create or replace function public.inventory_op(
  p_id   uuid,                      -- id de la acción, puesto por la app
  p_kind text,                      -- movement | purchase | production
  p_args jsonb,
  p_at   timestamptz default null   -- hora real si se hizo sin internet
) returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_uid  uuid := auth.uid();
  v_item uuid := (p_args->>'item_id')::uuid;
  v_qty  numeric := (p_args->>'quantity')::numeric;
  v_rows jsonb;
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
    if p_kind = 'purchase' then
      update public.purchases set created_at = p_at where created_at = now() and created_by = v_uid;
    end if;
  end if;
  return v_rows;
end; $fn$;

revoke all on function public.inventory_op(uuid, text, jsonb, timestamptz) from public, anon;
grant execute on function public.inventory_op(uuid, text, jsonb, timestamptz) to authenticated;
