-- Provider-agnostic integration readiness fields.
-- Idempotent: adds retry metadata and non-secret credential references only.

alter table public.integration_connections
  add column if not exists credential_ref text;
alter table public.integration_connections
  add column if not exists token_expires_at timestamptz;
alter table public.integration_connections
  add column if not exists last_error text;

alter table public.integration_webhook_events
  add column if not exists attempts integer not null default 0;
alter table public.integration_webhook_events
  add column if not exists next_attempt_at timestamptz;
alter table public.integration_webhook_events
  drop constraint if exists integration_webhook_events_attempts_check;
alter table public.integration_webhook_events
  add constraint integration_webhook_events_attempts_check check (attempts >= 0);

alter table public.email_outbox
  add column if not exists attempts integer not null default 0;
alter table public.email_outbox
  add column if not exists next_attempt_at timestamptz;
alter table public.email_outbox
  drop constraint if exists email_outbox_attempts_check;
alter table public.email_outbox
  add constraint email_outbox_attempts_check check (attempts >= 0);

create index if not exists integration_webhook_events_retry_idx
  on public.integration_webhook_events (next_attempt_at, created_at)
  where status in ('received', 'failed');

create index if not exists email_outbox_retry_idx
  on public.email_outbox (next_attempt_at, created_at)
  where status in ('queued', 'failed');
