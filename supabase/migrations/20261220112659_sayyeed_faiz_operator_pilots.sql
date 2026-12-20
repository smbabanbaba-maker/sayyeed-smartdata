-- Owner-only bank lookup quota and one-shot vendor pilots. No IDs or account numbers stored.
create table public.sayyeed_faiz_operator_lookup (
 user_id uuid primary key references auth.users(id) on delete cascade,
 bucket timestamptz not null,
 attempts integer not null check (attempts between 1 and 10)
);
create table public.sayyeed_faiz_operator_pilots (
 user_id uuid not null references auth.users(id) on delete restrict,
 kind text not null check (kind in ('nin','transfer')),
 state text not null default 'pending' check (state in ('pending','reported_success','review')),
 amount_kobo integer not null check (amount_kobo >= 0 and amount_kobo <= 10000),
 fee_kobo integer not null check (fee_kobo >= 0 and fee_kobo <= 10000),
 vendor_reference text check (vendor_reference is null or length(vendor_reference) <= 128),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key (user_id,kind)
);
alter table public.sayyeed_faiz_operator_lookup enable row level security;
alter table public.sayyeed_faiz_operator_pilots enable row level security;
revoke all on public.sayyeed_faiz_operator_lookup, public.sayyeed_faiz_operator_pilots from public, anon, authenticated;
grant select,insert,update on public.sayyeed_faiz_operator_lookup, public.sayyeed_faiz_operator_pilots to service_role;
create function public.sayyeed_faiz_claim_lookup(p_user uuid)
returns boolean language sql security invoker set search_path = '' as $$
 with claimed as (
 insert into public.sayyeed_faiz_operator_lookup as l (user_id,bucket,attempts)
 values (p_user,date_trunc('hour',statement_timestamp()),1)
 on conflict (user_id) do update set
 bucket=excluded.bucket,
 attempts=case when l.bucket=excluded.bucket then l.attempts+1 else 1 end
 where l.bucket<>excluded.bucket or l.attempts<10
 returning 1
 ) select exists(select 1 from claimed);
$$;
revoke all on function public.sayyeed_faiz_claim_lookup(uuid) from public,anon,authenticated;
grant execute on function public.sayyeed_faiz_claim_lookup(uuid) to service_role;
