begin;
-- Additive migration; does not modify or credit existing wallet records.
create table public.sayyeed_paystack_accounts (
  user_id uuid primary key references auth.users(id) on delete restrict,
  email text not null unique check(email = lower(email)),
  bank_slug text not null check(bank_slug in ('wema-bank','titan-paystack')),
  consent_at timestamptz not null,
  state text not null default 'pending' check(state in ('pending','ready','review')),
  customer_code text unique check(customer_code ~ '^CUS_[A-Za-z0-9]{1,80}$'),
  dedicated_id text unique check(dedicated_id ~ '^[0-9]+$'),
  account_number text unique check(account_number ~ '^[0-9]{10}$'),
  account_name text,
  bank_name text,
  created_at timestamptz not null default now(),
  check(state <> 'ready' or (customer_code is not null and dedicated_id is not null
    and account_number is not null and account_name is not null and bank_name is not null))
);
create table public.sayyeed_paystack_deposits (
  transaction_id text primary key check(transaction_id ~ '^[0-9]+$'),
  reference text not null unique check(reference ~ '^[A-Za-z0-9_.=-]{1,150}$'),
  user_id uuid not null references public.sayyeed_paystack_accounts(user_id) on delete restrict,
  gross_kobo bigint not null check(gross_kobo > 0),
  fee_kobo bigint not null check(fee_kobo >= 0 and fee_kobo < gross_kobo),
  credit_kobo bigint not null check(credit_kobo > 0 and credit_kobo <= gross_kobo),
  state text not null check(state in ('credited','review')),
  created_at timestamptz not null default now()
);
create index sayyeed_paystack_deposits_owner_time on public.sayyeed_paystack_deposits(user_id,created_at desc);
alter table public.sayyeed_paystack_accounts enable row level security;
alter table public.sayyeed_paystack_deposits enable row level security;
revoke all on public.sayyeed_paystack_accounts, public.sayyeed_paystack_deposits from public,anon,authenticated;
grant select,insert,update on public.sayyeed_paystack_accounts to service_role;
grant select,insert on public.sayyeed_paystack_deposits to service_role;
grant select,insert on public.sayyeed_wallet_entries to service_role;
grant usage,select on sequence public.sayyeed_wallet_entries_id_seq to service_role;

-- Service-role only. The account row lock serializes daily-limit decisions and credits.
-- Postgres commits the provider record and wallet ledger entry in one transaction.
create function public.sayyeed_credit_paystack(
  customer text, acct text, tx text, ref text, gross bigint, fee bigint, credit bigint,
  max_credit bigint, daily_limit bigint
) returns text language plpgsql security invoker set search_path='' as $$
declare owner_id uuid; prior public.sayyeed_paystack_deposits; outcome text; used numeric;
begin
  if customer is null or acct is null or tx is null or ref is null or
    tx !~ '^[0-9]+$' or ref !~ '^[A-Za-z0-9_.=-]{1,150}$' or
    gross is null or fee is null or credit is null or max_credit is null or daily_limit is null or
    gross<=0 or fee<0 or fee>=gross or credit<=0 or
    credit not in (gross,gross-fee) or max_credit<=0 or daily_limit<max_credit then
    return 'invalid';
  end if;
  select a.user_id into owner_id from public.sayyeed_paystack_accounts a
    where a.customer_code=customer and a.account_number=acct and a.state='ready' for update;
  if not found then return 'unmapped'; end if;
  select * into prior from public.sayyeed_paystack_deposits d where d.transaction_id=tx or d.reference=ref;
  if found then
    if prior.transaction_id<>tx or prior.reference<>ref or prior.user_id<>owner_id
       or prior.gross_kobo<>gross or prior.fee_kobo<>fee then return 'conflict'; end if;
    return prior.state; -- preserve original credit policy across retries
  end if;
  select coalesce(sum(d.gross_kobo),0) into used from public.sayyeed_paystack_deposits d
    where d.user_id=owner_id and d.state='credited'
    and d.created_at >= date_trunc('day',now(),'Africa/Lagos');
  outcome := case when gross>max_credit or used+gross>daily_limit then 'review' else 'credited' end;
  insert into public.sayyeed_paystack_deposits(transaction_id,reference,user_id,gross_kobo,fee_kobo,credit_kobo,state)
    values(tx,ref,owner_id,gross,fee,credit,outcome)
    on conflict do nothing;
  if not found then return 'conflict'; end if;
  if outcome='credited' then
    insert into public.sayyeed_wallet_entries(user_id,reference,description,amount_kobo)
      values(owner_id,'paystack:'||ref,'Paystack bank transfer',credit);
  end if;
  return outcome;
end $$;
revoke all on function public.sayyeed_credit_paystack(text,text,text,text,bigint,bigint,bigint,bigint,bigint) from public,anon,authenticated;
grant execute on function public.sayyeed_credit_paystack(text,text,text,text,bigint,bigint,bigint,bigint,bigint) to service_role;
notify pgrst,'reload schema';
commit;
