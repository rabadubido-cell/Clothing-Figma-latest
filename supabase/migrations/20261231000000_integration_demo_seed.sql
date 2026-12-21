-- Demo data for the Integrations page so the tables are not empty on first load.
-- Idempotent: safe to re-run.

insert into public.integration_webhook_events
  (provider, external_event_id, event_type, payload, signature_valid, status)
values
  ('tiktok-shop', 'SEED-EVT-1', 'order.created', '{"simulated": true, "seed": 1}'::jsonb, true, 'received'),
  ('payment', 'SEED-EVT-2', 'payment.paid', '{"simulated": true, "seed": 2}'::jsonb, true, 'received')
on conflict (provider, external_event_id) do nothing;

insert into public.channel_product_mappings (provider, variant_id, external_product_id, external_sku)
select 'tiktok-shop', v.variant_id, 'EXT-PROD-' || v.variant_id, 'EXT-SKU-' || v.variant_id
from public.product_variants v
where not exists (select 1 from public.channel_product_mappings)
order by v.variant_id
limit 1
on conflict do nothing;
