-- Replace the "minimal" report layout with a "job packet" — an internal crew
-- document (scope of work, blank services table, optional site map, photos +
-- sign-off). Postgres enums can't drop a value, so "minimal" stays in the type
-- but the app no longer offers it; audits still on it fall back to standard.
alter type report_template add value if not exists 'job_packet';

-- Optional aerial/site-map image the PM uploads for the job packet; renders on
-- its own page in the packet PDF.
alter table public.audits add column if not exists job_map_url text;
