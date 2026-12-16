-- ============================================================
-- Fase 7c — Índices para los filtros por fecha de Reportes
-- Correr en Supabase > SQL Editor
-- ============================================================

create index if not exists orders_history_archived_at_idx on public.orders_history (archived_at);
create index if not exists orders_updated_at_idx          on public.orders (updated_at);
create index if not exists payments_created_at_idx        on public.payments (created_at);
