-- ============================================================
-- Fase 3a — Tasa de cambio (multimoneda Bs/USD)
-- Correr en Supabase > SQL Editor
-- ============================================================

-- Tasa Euro: cuántos Bs equivale 1 USD. 0 = sin tasa configurada.
alter table public.restaurant_config
  add column if not exists exchange_rate numeric(14,4) not null default 0;
