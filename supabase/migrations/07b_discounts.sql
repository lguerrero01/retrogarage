-- ============================================================
-- Fase 7b — Descuentos al cobrar
-- Correr en Supabase > SQL Editor
-- total = subtotal - discount + tip (todo en USD). El reporte de caja ya
-- suma payments.total, así que el descuento queda reflejado sin tocarlo.
-- ============================================================

alter table public.payments
  add column if not exists discount        numeric(12,2) not null default 0,
  add column if not exists discount_reason text          not null default '';

alter table public.payments drop constraint if exists payments_discount_check;
alter table public.payments add constraint payments_discount_check
  check (discount >= 0 and discount <= subtotal and (discount = 0 or length(trim(discount_reason)) > 0));

-- Todo descuento queda en auditoría, lo registre quien lo registre
-- (el cajero no puede insertar en audit_log directamente).
create or replace function public.audit_payment_discount()
returns trigger
language plpgsql security definer set search_path = public as $fn$
begin
  if new.discount > 0 then
    insert into public.audit_log (action, actor_id, actor_name, entity, entity_id, reason, details)
    values ('discount', auth.uid(),
            coalesce((select name from public.profiles where id = auth.uid()), ''),
            'payment', new.id::text, new.discount_reason,
            jsonb_build_object('table', new.table_label, 'subtotal', new.subtotal, 'discount', new.discount));
  end if;
  return new;
end $fn$;

drop trigger if exists trg_audit_payment_discount on public.payments;
create trigger trg_audit_payment_discount
  after insert on public.payments
  for each row execute function public.audit_payment_discount();
