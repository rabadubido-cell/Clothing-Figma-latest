-- Add province and city columns to suppliers table.
-- Idempotent: safe to re-run.

alter table public.suppliers
  add column if not exists province text;
alter table public.suppliers
  add column if not exists city text;
