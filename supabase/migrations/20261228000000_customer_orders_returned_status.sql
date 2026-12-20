-- Allow the 'returned' status on customer orders.
-- Idempotent: safe to re-run.

alter table public.customer_orders
  drop constraint if exists customer_orders_status_check;

alter table public.customer_orders
  add constraint customer_orders_status_check
  check (status in (
    'pending_review', 'accepted', 'preparing', 'in_transit',
    'delivered', 'rejected', 'cancelled', 'returned'
  ));
