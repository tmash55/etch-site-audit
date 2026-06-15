-- Admin/team features: deactivatable users, and a fuller recommendation
-- sales funnel (suggested → reviewed → quoted → won/lost).
alter table public.users add column if not exists active boolean not null default true;

alter type recommendation_status add value if not exists 'quoted';
alter type recommendation_status add value if not exists 'won';
alter type recommendation_status add value if not exists 'lost';
