-- ============================================================
-- Fase 1c-2 — Modificadores obligatorios/opcionales por producto
-- Correr en Supabase > SQL Editor
-- ============================================================

alter table public.products
  add column if not exists modifier_groups jsonb not null default '[]';
