-- ============================================================
-- Fase 3b — Cobros con pagos mixtos + propinas
-- Correr en Supabase > SQL Editor
-- ============================================================

create table if not exists public.payments (
  id            uuid primary key default gen_random_uuid(),
  session_id    uuid,
  table_label   text not null default '',
  waiter_id     uuid references auth.users(id) on delete set null,
  waiter_name   text not null default '',
  subtotal      numeric(12,2) not null default 0,   -- USD
  tip           numeric(12,2) not null default 0,   -- USD
  total         numeric(12,2) not null default 0,   -- USD (subtotal + tip)
  exchange_rate numeric(14,4) not null default 0,
  methods       jsonb not null default '[]',        -- [{method, amountUsd, amountBs}]
  created_at    timestamptz not null default now()
);

alter table public.payments enable row level security;

drop policy if exists "payments_insert" on public.payments;
create policy "payments_insert" on public.payments
  for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and role in ('waiter','chef','admin')));

drop policy if exists "payments_read_admin" on public.payments;
create policy "payments_read_admin" on public.payments
  for select
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "payments_read_own" on public.payments;
create policy "payments_read_own" on public.payments
  for select
  using (waiter_id = auth.uid());

alter publication supabase_realtime add table public.payments;
