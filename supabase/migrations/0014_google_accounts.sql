-- Per-PM Google connection, used to create Gmail drafts of report emails.
-- The refresh token is secret, so this table has RLS enabled with NO policies:
-- only the service role (which bypasses RLS) can read or write it, and the
-- browser never touches it. Connection status is surfaced to the client via the
-- gmail_connected flag on public.users (covered by the existing select policy).
create table if not exists public.google_accounts (
  user_id uuid primary key references public.users(id) on delete cascade,
  google_email text not null,
  refresh_token text not null,
  scope text,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.google_accounts enable row level security;

alter table public.users
  add column if not exists gmail_connected boolean not null default false;
