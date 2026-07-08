-- ============================================================
-- Fase 4b — Costo de envío por zona de reparto
-- Correr en Supabase > SQL Editor
--
-- El costo de delivery varía según la zona ($1–$3). Se guarda una
-- lista de zonas [{name, fee}]. Si está vacía, se usa delivery_fee fijo.
-- ============================================================

alter table public.restaurant_config
  add column if not exists delivery_zones jsonb not null default '[]';
