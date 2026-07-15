-- The field-visit date shown on the report. Defaults to null; the PDF builder
-- falls back to the audit's start timestamp, while allowing a PM to correct it
-- on the review screen when necessary.
alter table public.audits add column if not exists report_date date;
