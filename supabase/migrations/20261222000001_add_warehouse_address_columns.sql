-- Add province and city columns to warehouses table.
-- Idempotent: safe to re-run.

alter table public.warehouses
  add column if not exists province text;
alter table public.warehouses
  add column if not exists city text;
