-- PM picks a report template when starting an audit.
create type report_template as enum ('standard', 'quarterly', 'minimal');

alter table public.audits
  add column template report_template not null default 'standard';
