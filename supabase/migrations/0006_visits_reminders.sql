-- Visit log (with timer), reminders, and owner-profile fields.

-- Timed visits: started on arrival, ended on departure, notes attached after.
create table public.property_visits (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  notes text,
  talked_to_owner boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index property_visits_property_idx on public.property_visits (property_id, started_at desc);
create trigger property_visits_updated_at before update on public.property_visits
  for each row execute function public.set_updated_at();

-- Follow-ups: "owner wants pricing on lighting", optionally dated.
create table public.property_reminders (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  note text not null,
  due_on date,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index property_reminders_property_idx on public.property_reminders (property_id, created_at desc);

-- Owner profile: what they care about, and the opportunity pipeline notes.
alter table public.properties
  add column owner_interests text,
  add column opportunity_notes text;

-- RLS: whole team can read/write (PMs cover each other's routes).
alter table public.property_visits enable row level security;
alter table public.property_reminders enable row level security;
create policy property_visits_all on public.property_visits
  for all to authenticated using (true) with check (true);
create policy property_reminders_all on public.property_reminders
  for all to authenticated using (true) with check (true);
