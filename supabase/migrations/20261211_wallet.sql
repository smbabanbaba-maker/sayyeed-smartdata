begin;
select pg_advisory_xact_lock(hashtext('sayyeed-wallet-v1'));

create table if not exists public.sayyeed_wallet_entries (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete restrict,
  reference text not null unique,
  description text not null,
  amount_kobo bigint not null check (amount_kobo <> 0),
  created_at timestamptz not null default now()
);

create index if not exists sayyeed_wallet_entries_user_id_idx
  on public.sayyeed_wallet_entries(user_id, id desc);
alter table public.sayyeed_wallet_entries enable row level security;
revoke all on public.sayyeed_wallet_entries from public, anon, authenticated;
grant select on public.sayyeed_wallet_entries to authenticated;
drop policy if exists own_wallet_entries on public.sayyeed_wallet_entries;
create policy own_wallet_entries on public.sayyeed_wallet_entries for select
  to authenticated using (user_id = (select auth.uid()));

create or replace function public.sayyeed_wallet_summary(before_id bigint default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'balance_kobo', coalesce((select sum(amount_kobo) from public.sayyeed_wallet_entries
      where user_id = (select auth.uid())), 0)::text,
    'entries', coalesce((select jsonb_agg(to_jsonb(entries) order by entries.sort_id desc)
      from (select id as sort_id, id::text as id, reference, description, amount_kobo::text, created_at
        from public.sayyeed_wallet_entries where user_id = (select auth.uid())
          and (before_id is null or id < before_id) order by sort_id desc limit 25) entries), '[]'::jsonb)
  )
$$;
revoke all on function public.sayyeed_wallet_summary(bigint) from public, anon, authenticated;
grant execute on function public.sayyeed_wallet_summary(bigint) to authenticated;
notify pgrst, 'reload schema';
commit;
