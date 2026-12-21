-- Reverse-logistics tracking for warehouse transfers.
-- Idempotent: safe to re-run.

alter table public.warehouse_transfers
  add column if not exists tracking_status text;
