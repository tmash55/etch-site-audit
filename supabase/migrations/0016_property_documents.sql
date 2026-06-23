-- Property documents: arbitrary files (contracts, proposals, permits, site maps,
-- etc.) a PM uploads against a specific property. Stored in a public-read bucket
-- with unguessable UUID paths, matching audit-photos / report-pdfs.
create table public.property_documents (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  uploaded_by uuid references public.users(id) on delete set null,
  title text not null,
  doc_type text not null default 'other',
  file_name text,
  storage_path text not null,
  storage_url text not null,
  mime_type text,
  size_bytes bigint,
  created_at timestamptz not null default now()
);
create index property_documents_property_idx on public.property_documents (property_id);

alter table public.property_documents enable row level security;

-- Same access rule as property_tags: the assigned PM or an admin.
create policy property_documents_all on public.property_documents for all to authenticated
  using (public.can_access_property(property_id))
  with check (public.can_access_property(property_id));

-- Storage bucket for the files themselves.
insert into storage.buckets (id, name, public)
values ('property-documents', 'property-documents', true)
on conflict (id) do nothing;

create policy "authenticated read property-documents" on storage.objects
  for select to authenticated
  using (bucket_id = 'property-documents');

create policy "authenticated write property-documents" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'property-documents');

create policy "authenticated update property-documents" on storage.objects
  for update to authenticated
  using (bucket_id = 'property-documents');

create policy "authenticated delete property-documents" on storage.objects
  for delete to authenticated
  using (bucket_id = 'property-documents');

create policy "public read property-documents" on storage.objects
  for select to anon
  using (bucket_id = 'property-documents');
