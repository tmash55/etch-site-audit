-- Phase 6: structured findings. A finding is a single issue or opportunity
-- noted during the walk; it can reference any photos from the same audit.

create type public.finding_kind as enum ('issue', 'opportunity');

create table public.audit_findings (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits(id) on delete cascade,
  kind public.finding_kind not null default 'issue',
  title text not null,
  detail text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create index audit_findings_audit_id_idx on public.audit_findings(audit_id);

create table public.audit_finding_photos (
  finding_id uuid not null references public.audit_findings(id) on delete cascade,
  photo_id uuid not null references public.audit_photos(id) on delete cascade,
  primary key (finding_id, photo_id)
);

create index audit_finding_photos_photo_id_idx
  on public.audit_finding_photos(photo_id);

alter table public.audit_findings enable row level security;
alter table public.audit_finding_photos enable row level security;

-- Findings inherit the audit's ownership rules.
create policy audit_findings_all on public.audit_findings for all to authenticated
  using (public.owns_audit(audit_id)) with check (public.owns_audit(audit_id));

-- Link rows are scoped through their parent finding's audit.
create policy audit_finding_photos_all on public.audit_finding_photos
  for all to authenticated
  using (
    exists (
      select 1 from public.audit_findings f
      where f.id = finding_id and public.owns_audit(f.audit_id)
    )
  )
  with check (
    exists (
      select 1 from public.audit_findings f
      where f.id = finding_id and public.owns_audit(f.audit_id)
    )
  );
