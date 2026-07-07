-- ============================================================
-- Fase 1a — Mapa de mesas (floor plan + estados)
-- Correr en Supabase > SQL Editor
-- ============================================================

create table if not exists public.restaurant_tables (
  id           uuid primary key default gen_random_uuid(),
  label        text not null,
  zone         text not null default '',
  capacity     int  not null default 4,
  pos_x        int  not null default 0,
  pos_y        int  not null default 0,
  shape        text not null default 'square'
                 check (shape in ('square','round','rect')),
  status       text not null default 'free'
                 check (status in ('free','occupied','bill','dirty')),
  merged_into  uuid references public.restaurant_tables(id) on delete set null,
  sort_order   int  not null default 0,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Mantener updated_at al día
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_restaurant_tables_touch on public.restaurant_tables;
create trigger trg_restaurant_tables_touch
  before update on public.restaurant_tables
  for each row execute procedure public.touch_updated_at();

-- ── Row Level Security ──────────────────────────────────────
alter table public.restaurant_tables enable row level security;

-- Lectura: cualquier usuario autenticado (staff y clientes logueados)
drop policy if exists "tables_read" on public.restaurant_tables;
create policy "tables_read" on public.restaurant_tables
  for select using (auth.role() = 'authenticated');

-- Alta/baja/edición de layout: solo admin
drop policy if exists "tables_admin_all" on public.restaurant_tables;
create policy "tables_admin_all" on public.restaurant_tables
  for all
  using      (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- Cambio de estado (ocupar / cuenta / sucia / liberar): staff (waiter, chef, admin)
drop policy if exists "tables_staff_update" on public.restaurant_tables;
create policy "tables_staff_update" on public.restaurant_tables
  for update
  using (exists (select 1 from public.profiles where id = auth.uid() and role in ('waiter','chef','admin')));

-- ── Realtime ────────────────────────────────────────────────
alter publication supabase_realtime add table public.restaurant_tables;

-- ── Datos de ejemplo (grilla simple) ────────────────────────
insert into public.restaurant_tables (label, zone, capacity, sort_order)
select 'Mesa ' || g, 'Salón', 4, g
from generate_series(1, 8) as g
where not exists (select 1 from public.restaurant_tables);
