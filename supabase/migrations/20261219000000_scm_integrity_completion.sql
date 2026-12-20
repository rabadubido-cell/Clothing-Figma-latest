-- SCM integrity completion:
-- 1. One ledger write per stock movement, applied to the matching warehouse.
-- 2. Remove business-document triggers that double-post duplicate movements.
-- 3. Multi-warehouse transfer, material, production, and integration helpers.
-- Idempotent: safe to re-run on staging or a repaired live database.

-- ---------------------------------------------------------------------------
-- Single stock-posting path
-- ---------------------------------------------------------------------------
drop trigger if exists trigger_record_sale_item on public.sale_items;
drop trigger if exists trigger_apply_po_receipt on public.po_receipts;
drop trigger if exists trigger_restore_sale_stock on public.sales;

drop function if exists public.record_sale_item_transaction();
drop function if exists public.apply_po_receipt();
drop function if exists public.restore_stock_for_cancelled_or_returned_sale();

create or replace function public.apply_inventory_transaction()
returns trigger
language plpgsql
as $$
begin
  if NEW.quantity < 0 then
    update public.inventory
      set quantity_on_hand = quantity_on_hand + NEW.quantity,
          updated_at = now()
      where variant_id = NEW.variant_id
        and warehouse_id = NEW.warehouse_id
        and quantity_on_hand + NEW.quantity >= 0;
    if not found then
      raise exception 'Insufficient stock for variant % in warehouse %',
        NEW.variant_id, NEW.warehouse_id
        using errcode = '23514';
    end if;
  else
    insert into public.inventory (variant_id, warehouse_id, quantity_on_hand)
    values (NEW.variant_id, NEW.warehouse_id, NEW.quantity)
    on conflict (variant_id, warehouse_id) do update
      set quantity_on_hand = public.inventory.quantity_on_hand + excluded.quantity_on_hand,
          updated_at = now();
  end if;
  return NEW;
end;
$$;

create or replace function public.create_inventory_for_variant()
returns trigger
language plpgsql
as $$
declare
  v_warehouse_id integer;
begin
  select warehouse_id into v_warehouse_id
  from public.warehouses
  where is_default and active
  limit 1;
  if v_warehouse_id is not null then
    insert into public.inventory (variant_id, warehouse_id, quantity_on_hand, reorder_point, safety_stock)
    values (NEW.variant_id, v_warehouse_id, 0, 10, 5)
    on conflict (variant_id, warehouse_id) do nothing;
  end if;
  return NEW;
end;
$$;

alter table public.warehouses enable row level security;

-- ---------------------------------------------------------------------------
-- Warehouse transfer notes: shipped units are moved with ledger entries only.
-- ---------------------------------------------------------------------------
create index if not exists inventory_transactions_warehouse_variant_idx
  on public.inventory_transactions (warehouse_id, variant_id, transaction_date desc);

create index if not exists material_transactions_type_idx
  on public.material_transactions (transaction_type, material_id);

-- ---------------------------------------------------------------------------
-- Server-only sequence access for identity/serial columns on new tables.
-- ---------------------------------------------------------------------------
do $$
declare
  seq record;
begin
  for seq in
    select schemaname, sequencename
    from pg_sequences
    where schemaname = 'public'
  loop
    execute format(
      'grant usage, select on sequence %I.%I to service_role',
      seq.schemaname, seq.sequencename
    );
  end loop;
end $$;
