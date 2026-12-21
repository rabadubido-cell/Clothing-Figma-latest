-- Enable Supabase Realtime on the operations tables so the app updates live.
-- Idempotent: skips tables already in the publication or on any error.

do $$
declare
  table_name text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach table_name in array array[
      'inventory',
      'inventory_transactions',
      'sales',
      'sale_items',
      'customer_orders',
      'customer_order_items',
      'customer_return_requests',
      'customer_return_items',
      'purchase_orders',
      'purchase_order_items',
      'warehouse_transfers',
      'operations_notifications'
    ]
    loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', table_name);
      exception
        when others then null;
      end;
    end loop;
  end if;
end $$;
