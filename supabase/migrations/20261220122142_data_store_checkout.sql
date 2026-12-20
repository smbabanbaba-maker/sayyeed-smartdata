-- Repeatable, independently reconciled data orders with processor budgets.
-- Retire the previous one-slot checkout without deleting any financial record.
create or replace function public.sayyeed_first_data_available() returns boolean
language sql security invoker set search_path='' as $$ select false $$;
create table public.sayyeed_data_limits(
 processor text primary key check(processor in ('faiz','tosy')),
 remaining_kobo bigint not null default 0 check(remaining_kobo between 0 and 5000000),
 updated_at timestamptz not null default now()
);
-- Initial bounded launch cap based on the previously inspected vendor wallet; not a live balance.
insert into public.sayyeed_data_limits(processor,remaining_kobo) values('faiz',10317),('tosy',0);
create table public.sayyeed_data_orders(
 order_ref uuid primary key references public.sayyeed_orders(ref),
 processor text not null references public.sayyeed_data_limits(processor),
 supplier_cost bigint not null check(supplier_cost between 1 and 1000000),
 vendor_reference text check(vendor_reference is null or vendor_reference ~ '^[A-Za-z0-9_-]{1,128}$'),
 reported_state text not null default 'pending' check(reported_state in ('pending','reported_success','review')),
 created_at timestamptz not null default now(),
 checked_at timestamptz,
 unique(processor,vendor_reference)
);
create unique index sayyeed_data_unresolved_processor on public.sayyeed_data_orders(processor) where checked_at is null;
alter table public.sayyeed_data_limits enable row level security;
alter table public.sayyeed_data_orders enable row level security;
revoke all on public.sayyeed_data_limits,public.sayyeed_data_orders from public,anon,authenticated;
grant select,update on public.sayyeed_data_limits to service_role;
grant select,insert,update on public.sayyeed_data_orders to service_role;

create function public.sayyeed_data_reserve(u uuid,r uuid,d text,p text,n text,b bigint,k bigint,v text,c bigint,live_balance bigint)
returns text language plpgsql security invoker set search_path='' as $$
declare prior public.sayyeed_data_orders; budget bigint; result text; day_spent bigint;
begin
 if v not in ('faiz','tosy') or p is null or p !~ '^0[789][0-9]{9}$' or n not in ('MTN','AIRTEL','GLO','9MOBILE') or b <=0 or c<=0 or c>1000000 or k<>c+8000 then return 'invalid'; end if;
 if v='faiz' and n<>'MTN' then return 'invalid'; end if;
 -- Serialize against both old Faiz checkout and simultaneous processor purchases.
 perform pg_advisory_xact_lock(717551213);
 select * into prior from public.sayyeed_data_orders where order_ref=r;
 if found then
  if (prior.processor,prior.supplier_cost) is distinct from (v,c) then return 'duplicate'; end if;
  result:=public.sayyeed_reserve(u,r,d,'Data',p,n,b,k);
  return case when result='conflict' then 'duplicate' else result end;
 end if;
 if exists(select 1 from public.sayyeed_orders where ref=r) then return 'duplicate'; end if;
 if exists(select 1 from public.sayyeed_data_orders where processor=v and checked_at is null) then return 'disabled'; end if;
 if v='faiz' and exists(select 1 from public.sayyeed_first_data_checkout where checked_at is null) then return 'disabled'; end if;
 if v='faiz' and exists(select 1 from public.sayyeed_faiz_operator_pilots where kind='data') then return 'disabled'; end if;
 select remaining_kobo into budget from public.sayyeed_data_limits where processor=v for update;
 if not found then return 'disabled'; end if;
 -- For Tosy, the authenticated account balance can safely supply a smaller live limit.
 -- If no current balance is available, no automatic spend is allowed.
 if v='tosy' then
  if live_balance is null or live_balance<c then return 'disabled'; end if;
  if budget=0 then budget:=least(live_balance,1000000); else budget:=least(budget,live_balance); end if;
 end if;
 if budget<c then return 'disabled'; end if;
 select coalesce(sum(supplier_cost),0) into day_spent from public.sayyeed_data_orders where processor=v and created_at>=date_trunc('day',now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
 if day_spent+c>1000000 then return 'disabled'; end if;
 result:=public.sayyeed_reserve(u,r,d,'Data',p,n,b,k);
 if result='reserved' then
  insert into public.sayyeed_data_orders(order_ref,processor,supplier_cost) values(r,v,c);
  if v='faiz' then update public.sayyeed_data_limits set remaining_kobo=remaining_kobo-c where processor=v; end if;
 end if;
 return case when result='conflict' then 'duplicate' else result end;
end $$;
create function public.sayyeed_data_record(r uuid,t text,s text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if s not in ('reported_success','review') or (s='reported_success' and (t is null or t !~ '^[A-Za-z0-9_-]{1,128}$')) or (t is not null and t !~ '^[A-Za-z0-9_-]{1,128}$') then return false; end if;
 update public.sayyeed_data_orders set reported_state=s,vendor_reference=t where order_ref=r and reported_state='pending' and checked_at is null;
 return found;
end $$;
create function public.sayyeed_data_review(r uuid,outcome text) returns text
language plpgsql security invoker set search_path='' as $$
declare launch public.sayyeed_data_orders; result text;
begin
 if outcome not in ('success','refunded') then return 'invalid'; end if;
 select * into launch from public.sayyeed_data_orders where order_ref=r for update;
 if not found then return 'missing'; end if;
 if launch.checked_at is not null then return (select state from public.sayyeed_orders where ref=r); end if;
 if launch.created_at>now()-interval '2 minutes' then return 'waiting'; end if;
 result:=public.sayyeed_settle(r,outcome);
 if result in ('success','refunded') then update public.sayyeed_data_orders set checked_at=now() where order_ref=r; end if;
 -- No automatic supplier budget replenishment: reconcile actual supplier debit first.
 return result;
end $$;
revoke all on function public.sayyeed_data_reserve(uuid,uuid,text,text,text,bigint,bigint,text,bigint,bigint),public.sayyeed_data_record(uuid,text,text),public.sayyeed_data_review(uuid,text) from public,anon,authenticated;
grant execute on function public.sayyeed_data_reserve(uuid,uuid,text,text,text,bigint,bigint,text,bigint,bigint),public.sayyeed_data_record(uuid,text,text),public.sayyeed_data_review(uuid,text) to service_role;
notify pgrst,'reload schema';
