-- Dedicated returns/quarantine location for damaged returned units.
-- Idempotent: safe to re-run.

insert into public.warehouses (warehouse_code, warehouse_name, is_default, active)
select 'RETURNS', 'Returns / Quarantine', false, true
where not exists (
  select 1 from public.warehouses where warehouse_code = 'RETURNS'
);
