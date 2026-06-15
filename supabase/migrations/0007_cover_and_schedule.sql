-- Property cover photo (used on the PDF cover + dashboard thumbnail) and a
-- scheduled "next audit" date that pins the property under Upcoming.
alter table public.properties
  add column cover_photo_url text,
  add column cover_photo_path text,
  add column next_audit_on date,
  add column next_audit_note text;
