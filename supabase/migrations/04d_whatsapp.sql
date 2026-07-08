-- ============================================================
-- Fase 4d — Número de WhatsApp del negocio para pedidos
-- Correr en Supabase > SQL Editor
--
-- Tras armar el pedido, el cliente puede enviarlo por WhatsApp al
-- negocio (wa.me) para coordinar el pago, además del comprobante in-app.
-- Formato: solo dígitos con código de país (ej. 584121234567).
-- ============================================================

alter table public.restaurant_config
  add column if not exists whatsapp_number text not null default '';
