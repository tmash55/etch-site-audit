-- Profile rework: let a property's scheduled audit repeat monthly.
alter table public.properties
  add column if not exists audit_recurring boolean not null default false;
