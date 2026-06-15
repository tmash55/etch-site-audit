-- Let a logged visit be marked cancelled (PM started the timer but the visit
-- didn't really happen / the appointment was cancelled).
alter table public.property_visits
  add column if not exists cancelled boolean not null default false;
