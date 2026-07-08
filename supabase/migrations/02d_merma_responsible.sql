-- ============================================================
-- Fase 2d — Merma con responsable
-- Correr en Supabase > SQL Editor
-- ============================================================

alter table public.inventory_movements
  add column if not exists responsible text not null default '';
