-- ============================================================
-- Fase 3d — Tasa de IVA para la factura del comensal
-- Correr en Supabase > SQL Editor
-- ============================================================

-- Porcentaje de IVA (Venezuela = 16). Se usa en la factura cuando el
-- cajero elige el modo "con IVA".
alter table public.restaurant_config
  add column if not exists iva_rate numeric(5,2) not null default 16;
