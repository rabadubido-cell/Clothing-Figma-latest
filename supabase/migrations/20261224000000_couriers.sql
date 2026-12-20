-- Couriers/3PL carriers. Idempotent: safe to re-run.

create table if not exists public.couriers (
  courier_id serial primary key,
  courier_name text not null,
  courier_code text not null,
  tracking_prefix text not null,
  contact text,
  active boolean not null default true,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists couriers_code_key on public.couriers (lower(courier_code));

insert into public.couriers (courier_name, courier_code, tracking_prefix, is_default)
values
  ('J&T Express', 'JNT', 'JNT', true),
  ('Shopee SPX', 'SPX', 'SPX', false),
  ('LBC Express', 'LBC', 'LBC', false)
on conflict do nothing;
