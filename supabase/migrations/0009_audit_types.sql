-- Audit types: monthly (one per property/month) vs custom (unlimited),
-- plus a custom title and a walkthrough-finished timestamp.
do $$ begin
  create type audit_type as enum ('monthly', 'custom');
exception when duplicate_object then null; end $$;

alter table public.audits
  add column if not exists audit_type audit_type not null default 'monthly',
  add column if not exists title text,
  add column if not exists finished_walkthrough_at timestamptz;

-- One monthly audit per property per month; custom audits are unconstrained.
alter table public.audits drop constraint if exists audits_property_id_audit_month_key;
create unique index if not exists audits_one_monthly_per_property_month_idx
  on public.audits (property_id, audit_month)
  where audit_type = 'monthly';
