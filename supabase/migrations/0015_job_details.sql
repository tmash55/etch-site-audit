-- Structured job-packet fields the PM fills in on the edit page (crew size,
-- hours, budget, sales rep, scope narrative). Rendered on the job packet PDF.
-- JSONB so the shape can evolve without further migrations.
alter table public.audits add column if not exists job_details jsonb;
