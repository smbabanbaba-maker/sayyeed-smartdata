create table public.sayyeed_nomba_requests (
 user_id uuid primary key references auth.users(id),
 account_ref text unique not null,
 requested_at timestamptz not null default now()
);
alter table public.sayyeed_nomba_requests enable row level security;
revoke all on public.sayyeed_nomba_requests from public, anon, authenticated;
grant select,insert,delete on public.sayyeed_nomba_requests to service_role;
notify pgrst,'reload schema';
