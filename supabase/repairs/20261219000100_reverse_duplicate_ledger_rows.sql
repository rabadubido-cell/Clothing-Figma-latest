-- Reverses historical duplicate ledger rows created when both the app handler
-- and the old business-document triggers posted the same movement.
-- Run in a transaction after approval; never edit/delete immutable ledger rows.

insert into public.inventory_transactions (
  variant_id, warehouse_id, user_id, transaction_type, quantity, remarks
)
select
  m.variant_id,
  m.warehouse_id,
  m.user_id,
  'ADJUSTMENT',
  -m.quantity,
  'Correction: reversed duplicate ' || m.transaction_type || ' ledger row ' || m.transaction_id
from public.inventory_transactions m
where (
    (
      m.transaction_type = 'SALE'
      and m.remarks like 'Sold via %'
      and exists (
        select 1
        from public.inventory_transactions t
        where t.transaction_id <> m.transaction_id
          and t.transaction_type = 'SALE'
          and t.variant_id = m.variant_id
          and t.warehouse_id = m.warehouse_id
          and t.quantity = m.quantity
          and t.transaction_date = m.transaction_date
          and t.remarks like 'Sale item %, sale %'
      )
    )
    or (
      m.transaction_type = 'RECEIPT'
      and m.remarks like 'Goods received against purchase order%'
      and exists (
        select 1
        from public.inventory_transactions t
        where t.transaction_id <> m.transaction_id
          and t.transaction_type = 'RECEIPT'
          and t.variant_id = m.variant_id
          and t.warehouse_id = m.warehouse_id
          and t.quantity = m.quantity
          and t.transaction_date = m.transaction_date
          and t.remarks like 'Receipt %, PO item %'
      )
    )
  )
  and not exists (
    select 1
    from public.inventory_transactions c
    where c.remarks = 'Correction: reversed duplicate ' || m.transaction_type || ' ledger row ' || m.transaction_id
  );

