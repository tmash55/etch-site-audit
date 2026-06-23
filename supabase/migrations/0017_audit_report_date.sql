-- The date the audit/report was completed. Defaults to null; the PDF builder
-- falls back to "today" so existing audits keep their current behaviour, but a
-- PM can now set an explicit completion date on the review screen.
alter table public.audits add column if not exists report_date date;
