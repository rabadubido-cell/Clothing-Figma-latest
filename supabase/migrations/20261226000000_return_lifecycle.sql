-- Return lifecycle: resolution, extended statuses, reverse-logistics tracking.
-- Idempotent: safe to re-run.

alter table public.customer_return_requests
  add column if not exists resolution text not null default 'refund',
  add column if not exists return_courier_name text,
  add column if not exists return_tracking_number text,
  add column if not exists received_at timestamptz,
  add column if not exists restocked_at timestamptz;

alter table public.customer_return_requests
  drop constraint if exists customer_return_requests_resolution_check;
alter table public.customer_return_requests
  add constraint customer_return_requests_resolution_check
  check (resolution in ('refund', 'exchange', 'replacement'));

alter table public.customer_return_requests
  drop constraint if exists customer_return_requests_status_check;
alter table public.customer_return_requests
  add constraint customer_return_requests_status_check
  check (status in (
    'pending_review', 'approved', 'declined', 'partially_received', 'awaiting_refund', 'refunded',
    'picked_up', 'in_transit_to_port', 'in_transit', 'heading_to_destination',
    'out_for_return', 'received', 'restocked', 'replacement_shipped'
  ));
