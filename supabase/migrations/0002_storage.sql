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
