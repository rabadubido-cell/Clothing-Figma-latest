-- Replenishment plans. Idempotent: safe to re-run.

create table if not exists public.plans (
  plan_id serial primary key,
  plan_name text not null,
  period_start date,
  period_end date,
  status text not null default 'draft' check (status in ('draft', 'active', 'completed')),
  notes text,
  created_by uuid references public.users(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.plan_items (
  plan_item_id serial primary key,
  plan_id integer not null references public.plans(plan_id) on delete cascade,
  variant_id integer not null references public.product_variants(variant_id) on delete cascade,
  planned_quantity integer not null default 0,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists plan_items_plan_id_idx on public.plan_items (plan_id);
