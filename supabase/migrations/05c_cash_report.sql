-- ============================================================
-- Fase 5c — Reportes X/Z de caja (desglose de turno)
-- Correr en Supabase > SQL Editor
-- ============================================================
-- Un solo RPC sirve para X (caja abierta, ventana hasta now())
-- y para Z (caja cerrada, ventana hasta closed_at).
-- security definer: los cobros (payments) no son legibles por el
-- rol cashier via RLS, por eso se computa en el servidor.

create or replace function public.cash_register_report(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_uid uuid; v_role text; v_reg record;
  v_from timestamptz; v_to timestamptz;
  v_by_method jsonb; v_sales_total numeric; v_tips numeric; v_tx int;
  v_cash_sales numeric; v_in numeric; v_out numeric; v_expected numeric;
begin
  v_uid := auth.uid();
  select role into v_role from public.profiles where id = v_uid;
  if v_role not in ('admin','cashier') then raise exception 'Forbidden'; end if;

  select * into v_reg from public.cash_registers where id = p_id;
  if not found then raise exception 'Caja no encontrada'; end if;
  -- el cajero solo puede ver sus propias cajas
  if v_role = 'cashier' and v_reg.cashier_id <> v_uid then raise exception 'Forbidden'; end if;

  v_from := v_reg.opened_at;
  v_to   := coalesce(v_reg.closed_at, now());

  -- Ventas por metodo de pago en la ventana del turno
  select coalesce(
           jsonb_agg(jsonb_build_object('method', method, 'amountUsd', round(amt,2), 'count', cnt)
                     order by method),
           '[]'::jsonb)
    into v_by_method
  from (
    select (m->>'method') as method,
           sum((m->>'amountUsd')::numeric) as amt,
           count(*) as cnt
    from public.payments p, jsonb_array_elements(p.methods) m
    where p.created_at >= v_from and p.created_at <= v_to
    group by (m->>'method')
  ) s;

  select coalesce(sum(total),0), coalesce(sum(tip),0), count(*)
    into v_sales_total, v_tips, v_tx
  from public.payments
  where created_at >= v_from and created_at <= v_to;

  -- Efectivo (Bs + divisas) para el esperado en gaveta
  select coalesce(sum((m->>'amountUsd')::numeric), 0) into v_cash_sales
  from public.payments p, jsonb_array_elements(p.methods) m
  where p.created_at >= v_from and p.created_at <= v_to
    and (m->>'method') in ('cash_bs','cash_usd');

  select coalesce(sum(amount),0) into v_in  from public.cash_movements where register_id = p_id and type = 'in';
  select coalesce(sum(amount),0) into v_out from public.cash_movements where register_id = p_id and type = 'out';

  v_expected := coalesce(v_reg.base_amount,0) + v_cash_sales + v_in - v_out;

  return jsonb_build_object(
    'id',           v_reg.id,
    'cashierName',  v_reg.cashier_name,
    'status',       v_reg.status,
    'openedAt',     v_reg.opened_at,
    'closedAt',     v_reg.closed_at,
    'baseAmount',   round(coalesce(v_reg.base_amount,0),2),
    'exchangeRate', v_reg.exchange_rate,
    'byMethod',     v_by_method,
    'salesTotal',   round(v_sales_total,2),
    'tipsTotal',    round(v_tips,2),
    'txCount',      v_tx,
    'cashIn',       round(v_in,2),
    'cashOut',      round(v_out,2),
    'expectedCash', round(v_expected,2),
    'countedUsd',   round(coalesce(v_reg.counted_usd,0),2),
    'countedBs',    round(coalesce(v_reg.counted_bs,0),2),
    'countedPos',   round(coalesce(v_reg.counted_pos,0),2),
    'countedCash',  round(coalesce(v_reg.counted_cash,0),2),
    'differential', round(coalesce(v_reg.differential,0),2)
  );
end; $fn$;

revoke all on function public.cash_register_report(uuid) from public;
grant execute on function public.cash_register_report(uuid) to authenticated;
