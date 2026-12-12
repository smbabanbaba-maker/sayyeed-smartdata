create table public.sayyeed_nomba_live_accounts (
 user_id uuid primary key references auth.users(id) on delete restrict,
 account_ref text unique not null,
 account_number text unique not null check(account_number ~ '^[0-9]{10}$'),
 created_at timestamptz not null default now()
);
alter table public.sayyeed_nomba_live_accounts enable row level security;
revoke all on public.sayyeed_nomba_live_accounts from public,anon,authenticated;
grant select,insert on public.sayyeed_nomba_live_accounts to service_role;

create function public.sayyeed_credit_nomba(ref text, acct text, tx text, kobo bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
 if kobo is null or kobo<=0 or tx is null or tx !~ '^[A-Za-z0-9_-]{1,150}$' then return false; end if;
 select user_id into strict owner_id from public.sayyeed_nomba_live_accounts
 where account_ref=ref and account_number=acct;
 insert into public.sayyeed_wallet_entries(user_id,reference,description,amount_kobo)
 values(owner_id,'nomba:'||tx,'Nomba bank transfer',kobo)
 on conflict(reference) do nothing;
 return exists(select 1 from public.sayyeed_wallet_entries
 where reference='nomba:'||tx and user_id=owner_id and amount_kobo=kobo);
end $$;
revoke all on function public.sayyeed_credit_nomba(text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.sayyeed_credit_nomba(text,text,text,bigint) to service_role;
notify pgrst,'reload schema';
