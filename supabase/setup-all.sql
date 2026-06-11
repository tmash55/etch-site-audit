-- Etch Property Audit — core schema
create extension if not exists pgcrypto;

create type user_role as enum ('admin', 'project_manager', 'manager');
create type external_source as enum ('hubspot', 'aspire', 'manual');
create type audit_status as enum ('draft', 'generated', 'pending_approval', 'approved', 'sent', 'archived');
create type photo_category as enum ('looks_good', 'needs_improvement', 'upsell', 'other');
create type recommendation_priority as enum ('low', 'medium', 'high');
create type recommendation_status as enum ('suggested', 'reviewed', 'pushed_to_crm', 'dismissed');
create type email_status as enum ('queued', 'sent', 'delivered', 'opened', 'clicked', 'bounced', 'failed');

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  phone text,
  role user_role not null default 'project_manager',
  hubspot_owner_id text,
  aspire_user_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  external_source external_source not null default 'manual',
  external_id text,
  name text not null,
  address_line_1 text not null,
  address_line_2 text,
  city text not null,
  state text not null,
  postal_code text not null,
  assigned_pm_user_id uuid references public.users(id) on delete set null,
  owner_contact_name text not null,
  owner_contact_email text not null,
  owner_contact_phone text,
  hubspot_company_id text,
  hubspot_contact_id text,
  aspire_property_id text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index properties_assigned_pm_idx on public.properties (assigned_pm_user_id) where active;

create table public.audits (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  pm_user_id uuid not null references public.users(id),
  audit_month date not null, -- first day of the month
  status audit_status not null default 'draft',
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, audit_month)
);
create index audits_pm_month_idx on public.audits (pm_user_id, audit_month);

create table public.audit_photos (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits(id) on delete cascade,
  storage_path text not null,
  storage_url text not null,
  thumbnail_url text,
  category photo_category not null default 'other',
  caption text,
  ai_caption text,
  sort_order int not null default 0,
  taken_at timestamptz,
  latitude double precision,
  longitude double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index audit_photos_audit_idx on public.audit_photos (audit_id, category, sort_order);

create table public.audit_notes (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits(id) on delete cascade,
  raw_text text,
  audio_path text,
  audio_url text,
  transcript text,
  cleaned_summary text,
  good_observations text,
  improvement_observations text,
  upsell_opportunities text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index audit_notes_audit_idx on public.audit_notes (audit_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits(id) on delete cascade,
  version int not null default 1,
  title text not null,
  html_url text,
  pdf_path text,
  pdf_url text,
  generated_copy_json jsonb,
  approved_by_user_id uuid references public.users(id),
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (audit_id, version)
);

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  category text not null,
  description text not null,
  priority recommendation_priority not null default 'medium',
  estimated_value numeric,
  status recommendation_status not null default 'suggested',
  hubspot_deal_id text,
  aspire_opportunity_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recommendations_audit_idx on public.recommendations (audit_id);

create table public.email_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.reports(id) on delete set null,
  audit_id uuid not null references public.audits(id) on delete cascade,
  recipient_email text not null,
  subject text,
  body_text text,
  provider_message_id text,
  status email_status not null default 'queued',
  event_payload_json jsonb,
  created_at timestamptz not null default now()
);
create index email_events_audit_idx on public.email_events (audit_id);

-- keep updated_at fresh
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['users','properties','audits','audit_photos','audit_notes','recommendations']
  loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- auto-create a public.users row when an auth user is created
create or replace function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, name, email, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.email,
    coalesce((new.raw_user_meta_data->>'role')::user_role, 'project_manager')
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- RLS
alter table public.users enable row level security;
alter table public.properties enable row level security;
alter table public.audits enable row level security;
alter table public.audit_photos enable row level security;
alter table public.audit_notes enable row level security;
alter table public.reports enable row level security;
alter table public.recommendations enable row level security;
alter table public.email_events enable row level security;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users where id = auth.uid() and role in ('admin','manager'))
$$;

create or replace function public.owns_audit(a_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.audits where id = a_id and pm_user_id = auth.uid()) or public.is_admin()
$$;

-- users: any signed-in Etch user can read names/roles; users update only themselves
create policy users_select on public.users for select to authenticated using (true);
create policy users_update on public.users for update to authenticated using (id = auth.uid());

-- properties: PMs see their assignments, admins see all; authenticated users may import/update (MVP)
create policy properties_select on public.properties for select to authenticated
  using (assigned_pm_user_id = auth.uid() or public.is_admin());
create policy properties_insert on public.properties for insert to authenticated with check (true);
create policy properties_update on public.properties for update to authenticated
  using (assigned_pm_user_id = auth.uid() or public.is_admin());

-- audits and children: the assigned PM (or admin) has full access
create policy audits_all on public.audits for all to authenticated
  using (pm_user_id = auth.uid() or public.is_admin())
  with check (pm_user_id = auth.uid() or public.is_admin());

create policy audit_photos_all on public.audit_photos for all to authenticated
  using (public.owns_audit(audit_id)) with check (public.owns_audit(audit_id));

create policy audit_notes_all on public.audit_notes for all to authenticated
  using (public.owns_audit(audit_id)) with check (public.owns_audit(audit_id));

create policy reports_all on public.reports for all to authenticated
  using (public.owns_audit(audit_id)) with check (public.owns_audit(audit_id));

create policy recommendations_all on public.recommendations for all to authenticated
  using (public.owns_audit(audit_id)) with check (public.owns_audit(audit_id));

create policy email_events_all on public.email_events for all to authenticated
  using (public.owns_audit(audit_id)) with check (public.owns_audit(audit_id));
-- Storage buckets for audit photos, generated reports, and voice notes.
-- Photos and PDFs are public-read (unguessable UUID paths) so reports and emails
-- can reference them without signed-URL expiry. Audio stays private.
insert into storage.buckets (id, name, public)
values
  ('audit-photos', 'audit-photos', true),
  ('report-pdfs', 'report-pdfs', true),
  ('audit-audio', 'audit-audio', false)
on conflict (id) do nothing;

create policy "authenticated read audit buckets" on storage.objects
  for select to authenticated
  using (bucket_id in ('audit-photos', 'report-pdfs', 'audit-audio'));

create policy "authenticated write audit buckets" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('audit-photos', 'report-pdfs', 'audit-audio'));

create policy "authenticated update audit buckets" on storage.objects
  for update to authenticated
  using (bucket_id in ('audit-photos', 'report-pdfs', 'audit-audio'));

create policy "authenticated delete audit buckets" on storage.objects
  for delete to authenticated
  using (bucket_id in ('audit-photos', 'report-pdfs', 'audit-audio'));

create policy "public read photos and pdfs" on storage.objects
  for select to anon
  using (bucket_id in ('audit-photos', 'report-pdfs'));
-- Demo users + realistic seed properties (replace via CSV import when the real
-- Aspire/HubSpot export is available).
-- Logins:  pm@etchoutdoor.com / EtchDemo2026!   admin@etchoutdoor.com / EtchDemo2026!

do $$
declare
  pm_id uuid := '11111111-1111-4111-8111-111111111111';
  admin_id uuid := '22222222-2222-4222-8222-222222222222';
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
    email_change, email_change_token_new)
  values
    ('00000000-0000-0000-0000-000000000000', pm_id, 'authenticated', 'authenticated',
     'pm@etchoutdoor.com', crypt('EtchDemo2026!', gen_salt('bf')), now(),
     '{"provider":"email","providers":["email"]}', '{"name":"Jenna Bartelme","role":"project_manager"}',
     now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', admin_id, 'authenticated', 'authenticated',
     'admin@etchoutdoor.com', crypt('EtchDemo2026!', gen_salt('bf')), now(),
     '{"provider":"email","providers":["email"]}', '{"name":"Etch Admin","role":"admin"}',
     now(), now(), '', '', '', '')
  on conflict (id) do nothing;

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values
    (gen_random_uuid(), pm_id, pm_id::text,
     jsonb_build_object('sub', pm_id::text, 'email', 'pm@etchoutdoor.com', 'email_verified', true),
     'email', now(), now(), now()),
    (gen_random_uuid(), admin_id, admin_id::text,
     jsonb_build_object('sub', admin_id::text, 'email', 'admin@etchoutdoor.com', 'email_verified', true),
     'email', now(), now(), now())
  on conflict do nothing;

  update public.users set phone = '515-823-8117' where id = pm_id;

  insert into public.properties
    (name, address_line_1, city, state, postal_code, assigned_pm_user_id,
     owner_contact_name, owner_contact_email, owner_contact_phone, external_source)
  values
    ('Cornerstone Commons HOA', '4200 Cornerstone Dr', 'West Des Moines', 'IA', '50266', pm_id,
     'Mark Reynolds', 'mreynolds@cornerstonecommons.example.com', '515-555-0141', 'manual'),
    ('Prairie Trail Office Park', '1305 SW Vintage Pkwy', 'Ankeny', 'IA', '50023', pm_id,
     'Susan Hartley', 'shartley@prairietrailop.example.com', '515-555-0192', 'manual'),
    ('Jordan Creek Medical Plaza', '6800 Mills Civic Pkwy', 'West Des Moines', 'IA', '50266', pm_id,
     'David Kim', 'dkim@jcmedicalplaza.example.com', '515-555-0117', 'manual'),
    ('The Reserve at Glen Oaks', '1401 Glen Oaks Dr', 'West Des Moines', 'IA', '50266', pm_id,
     'Patricia Vance', 'pvance@reserveglenoaks.example.com', '515-555-0163', 'manual'),
    ('Brookview Senior Living', '2910 Westown Pkwy', 'West Des Moines', 'IA', '50266', pm_id,
     'Tom Caldwell', 'tcaldwell@brookviewliving.example.com', '515-555-0128', 'manual'),
    ('Heritage Bank — Urbandale Branch', '8800 Douglas Ave', 'Urbandale', 'IA', '50322', pm_id,
     'Angela Foster', 'afoster@heritagebank.example.com', '515-555-0174', 'manual'),
    ('Stonebridge Townhomes', '5520 NW 86th St', 'Johnston', 'IA', '50131', pm_id,
     'Carlos Mendez', 'cmendez@stonebridgetownhomes.example.com', '515-555-0156', 'manual'),
    ('Raccoon River Corporate Center', '1080 Jordan Creek Pkwy', 'West Des Moines', 'IA', '50266', pm_id,
     'Lisa Tran', 'ltran@raccoonrivercc.example.com', '515-555-0135', 'manual'),
    ('Maple Grove Retail Plaza', '2150 E 1st St', 'Grimes', 'IA', '50111', pm_id,
     'Brian Olsen', 'bolsen@maplegroveplaza.example.com', '515-555-0149', 'manual'),
    ('Kyndal''s House', '812 42nd St', 'Des Moines', 'IA', '50312', pm_id,
     'Kyndal Brown', 'kyndal.brown@example.com', '515-555-0102', 'manual');
end $$;
