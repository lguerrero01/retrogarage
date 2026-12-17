-- ============================================================
-- Fase 2f — Deshacer una merma cargada por error
-- Correr en Supabase > SQL Editor
-- No se borra el movimiento original: se registra una entrada que lo
-- compensa (reversal_of) y el trigger de stock devuelve la cantidad.
-- ============================================================

alter table public.inventory_movements
  add column if not exists reversal_of uuid references public.inventory_movements(id) on delete set null;

-- Una merma se deshace una sola vez
create unique index if not exists inventory_movements_reversal_once
  on public.inventory_movements(reversal_of) where reversal_of is not null;

-- Toda reversa queda en auditoría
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
  -- Las salidas de una venta las escriben 02a/02b/02e con este prefijo: no son mermas
  if v_orig.reason ~ '^(Venta|Packaging) ' then
    raise exception 'Esa salida es de una venta; para revertirla se anula la ronda';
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

drop trigger if exists trg_audit_merma_reversal on public.inventory_movements;
create trigger trg_audit_merma_reversal
  before insert on public.inventory_movements
  for each row execute function public.audit_merma_reversal();
