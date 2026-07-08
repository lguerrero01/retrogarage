-- ============================================================
-- Fase 4c — Ubicación por Google Maps en la dirección de entrega
-- Correr en Supabase > SQL Editor
--
-- Guarda un link de ubicación (compartido por el cliente desde su GPS
-- o pegado desde Google Maps) para que el repartidor navegue exacto.
-- La dirección del pedido lleva mapUrl dentro del jsonb delivery_address.
-- ============================================================

alter table public.customer_addresses
  add column if not exists map_url text not null default '';
