-- Bilal webhook inbox. Only the server may record/read signed events.
create table if not exists public.sayyeed_bilal_events (
 event_hash text primary key check(event_hash ~ '^[a-f0-9]{64}$'),
 provider_transid text,
 request_id text,
 service text,
 status text not null check(status in ('pending','success','fail')),
 received_at timestamptz not null default now(),
 check(provider_transid is not null or request_id is not null)
);
create index if not exists sayyeed_bilal_events_transid on public.sayyeed_bilal_events(provider_transid) where provider_transid is not null;
create index if not exists sayyeed_bilal_events_request_id on public.sayyeed_bilal_events(request_id) where request_id is not null;
alter table public.sayyeed_bilal_events enable row level security;
revoke all on public.sayyeed_bilal_events from public,anon,authenticated;
grant select,insert on public.sayyeed_bilal_events to service_role;
notify pgrst,'reload schema';
