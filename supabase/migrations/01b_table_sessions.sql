-- ============================================================
-- Fase 1b — Sesión de mesa (cuenta) + enlace de órdenes
-- Correr en Supabase > SQL Editor
-- ============================================================

create table if not exists public.table_sessions (
  id            uuid primary key default gen_random_uuid(),
  table_id      uuid references public.restaurant_tables(id) on delete set null,
  waiter_id     uuid references auth.users(id) on delete set null,
  status        text not null default 'open'
                  check (status in ('open','bill','closed')),
  guest_count   int  not null default 1,
  customer_name text not null default '',
  total         numeric(10,2) not null default 0,
  opened_at     timestamptz not null default now(),
  closed_at     timestamptz
);

-- updated-like trigger no hace falta; se usa closed_at explícito.

-- Enlace de órdenes a la sesión/mesa
alter table public.orders
  add column if not exists session_id uuid references public.table_sessions(id) on delete set null,
  add column if not exists table_id   uuid references public.restaurant_tables(id) on delete set null;

alter table public.orders_history
  add column if not exists session_id uuid,
  add column if not exists table_id   uuid;

-- ── Row Level Security ──────────────────────────────────────
alter table public.table_sessions enable row level security;

drop policy if exists "sessions_read" on public.table_sessions;
create policy "sessions_read" on public.table_sessions
  for select using (auth.role() = 'authenticated');

drop policy if exists "sessions_staff_insert" on public.table_sessions;
create policy "sessions_staff_insert" on public.table_sessions
  for insert
  with check (exists (select 1 from public.profiles where id = auth.uid() and role in ('waiter','admin')));

drop policy if exists "sessions_staff_update" on public.table_sessions;
create policy "sessions_staff_update" on public.table_sessions
  for update
  using (exists (select 1 from public.profiles where id = auth.uid() and role in ('waiter','chef','admin')));

drop policy if exists "sessions_admin_delete" on public.table_sessions;
create policy "sessions_admin_delete" on public.table_sessions
  for delete
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- ── Realtime ────────────────────────────────────────────────
alter publication supabase_realtime add table public.table_sessions;
