-- ============================================================
-- Fase 2i — Conteo físico de inventario
-- Correr en Supabase > SQL Editor
--
-- Aplica de una vez lo contado a mano: por cada insumo cuyo conteo difiere
-- del sistema registra un movimiento 'ajuste' (fija el stock en lo contado)
-- con la diferencia en el motivo, y deja un evento en auditoría.
-- Todo o nada: si algo falla, no queda un conteo a medias.
--
-- p_counts = [{ itemId, counted }]   (solo los insumos contados)
-- Devuelve [{ item, before, after, diff }] de los que cambiaron.
-- ============================================================

create or replace function public.apply_stock_count(p_counts jsonb, p_note text default '')
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_name text;
  v_note text := coalesce(trim(p_note), '');
  c jsonb;
  v_item record;
  v_counted numeric;
  v_diff numeric;
  v_changes jsonb := '[]'::jsonb;
begin
  select role, name into v_role, v_name from public.profiles where id = v_uid;
  if v_role is null or v_role not in ('chef','admin') then
    raise exception 'Forbidden: chef o admin';
  end if;
  if jsonb_typeof(p_counts) is distinct from 'array' then
    raise exception 'Conteo invalido';
  end if;

  for c in select value from jsonb_array_elements(p_counts) as t(value) loop
    v_counted := (c->>'counted')::numeric;
    if v_counted is null or v_counted < 0 then
      raise exception 'Cantidad invalida en el conteo';
    end if;

    select id, name, quantity into v_item
      from public.inventory_items where id = (c->>'itemId')::uuid for update;
    if not found then raise exception 'Insumo no encontrado'; end if;

    v_diff := v_counted - v_item.quantity;
    if v_diff = 0 then continue; end if;

    insert into public.inventory_movements(item_id, type, quantity, reason, responsible, created_by)
    values (v_item.id, 'ajuste', v_counted,
            'Conteo físico (' || case when v_diff > 0 then '+' else '' end || (v_diff::float8)::text || ')'
              || case when v_note <> '' then ' · ' || v_note else '' end,
            '', v_uid);

    v_changes := v_changes || jsonb_build_object(
      'item', v_item.name, 'before', v_item.quantity, 'after', v_counted, 'diff', v_diff);
  end loop;

  if jsonb_array_length(v_changes) > 0 then
    insert into public.audit_log (action, actor_id, actor_name, entity, entity_id, reason, details)
    values ('stock_count', v_uid,
            coalesce(v_name, ''), 'inventory', '', v_note,
            jsonb_build_object('counted', jsonb_array_length(p_counts),
                               'changed', jsonb_array_length(v_changes),
                               'changes', v_changes));
  end if;

  return v_changes;
end;
$fn$;

revoke all on function public.apply_stock_count(jsonb, text) from public;
grant execute on function public.apply_stock_count(jsonb, text) to authenticated;
