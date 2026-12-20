-- Structured return condition + customer message.
-- Idempotent: safe to re-run.

alter table public.customer_return_requests
  add column if not exists condition text not null default 'other',
  add column if not exists customer_message text;

alter table public.customer_return_items
  add column if not exists item_condition text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'customer_return_requests_condition_check'
  ) then
    alter table public.customer_return_requests
      add constraint customer_return_requests_condition_check
      check (condition in ('new', 'damaged', 'wrong_item', 'scam', 'missing_parts', 'other'));
  end if;
end $$;
