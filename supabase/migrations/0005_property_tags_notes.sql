-- PM-created tags (e.g. "A Client", "B Client") assignable to properties,
-- plus free-form property-level notes.
create table public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.property_tags (
  property_id uuid not null references public.properties(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (property_id, tag_id)
);

alter table public.properties add column notes text;

alter table public.tags enable row level security;
alter table public.property_tags enable row level security;

create policy tags_select on public.tags for select to authenticated using (true);
create policy tags_insert on public.tags for insert to authenticated with check (true);
create policy tags_delete on public.tags for delete to authenticated using (true);

create or replace function public.can_access_property(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.properties
    where id = p_id and (assigned_pm_user_id = auth.uid() or public.is_admin())
  )
$$;

create policy property_tags_all on public.property_tags for all to authenticated
  using (public.can_access_property(property_id))
  with check (public.can_access_property(property_id));
