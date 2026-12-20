-- A single wallet-backed customer order until actual delivery is checked.
-- Do not allow an old deployment to keep placing the parallel merchant data test.
alter table public.sayyeed_faiz_operator_pilots add constraint sayyeed_merchant_data_retired check(kind <> 'data') not valid;
create table public.sayyeed_first_data_checkout (
 slot smallint primary key default 1 check(slot=1),
 order_ref uuid unique not null references public.sayyeed_orders(ref),
 vendor_reference text unique check(vendor_reference is null or vendor_reference ~ '^[A-Za-z0-9_-]{1,128}$'),
 reported_state text not null default 'pending' check(reported_state in ('pending','reported_success','review')),
 created_at timestamptz not null default now(),
 checked_at timestamptz
);
alter table public.sayyeed_first_data_checkout enable row level security;
revoke all on public.sayyeed_first_data_checkout from public,anon,authenticated;
grant select,insert,update on public.sayyeed_first_data_checkout to service_role;
create function public.sayyeed_first_data_available() returns boolean
language sql security invoker set search_path='' as $$
 select not exists(select 1 from public.sayyeed_first_data_checkout)
 and not exists(select 1 from public.sayyeed_faiz_operator_pilots where kind='data')
$$;
create function public.sayyeed_first_data_reserve(u uuid,r uuid,d text,p text) returns text
language plpgsql security invoker set search_path='' as $$
declare existing uuid; outcome text;
begin
 if p is null or p !~ '^0[789][0-9]{9}$' then return 'invalid'; end if;
 perform pg_advisory_xact_lock(717551213);
 select order_ref into existing from public.sayyeed_first_data_checkout where slot=1;
 if found then
  if existing=r then
   -- Same request still must pass the ordinary PIN check and owner/quote match.
   outcome:=public.sayyeed_reserve(u,r,d,'Data',p,'MTN',213,16500);
   return case when outcome='conflict' then 'duplicate' else outcome end;
  end if;
  return 'disabled';
 end if;
 if not public.sayyeed_first_data_available() then return 'disabled'; end if;
 if exists(select 1 from public.sayyeed_orders where ref=r) then return 'duplicate'; end if;
 outcome:=public.sayyeed_reserve(u,r,d,'Data',p,'MTN',213,16500);
 if outcome='reserved' then
  insert into public.sayyeed_first_data_checkout(order_ref) values(r);
 end if;
 return case when outcome='conflict' then 'duplicate' else outcome end;
end $$;
create function public.sayyeed_first_data_record(r uuid,t text,s text) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if s not in ('reported_success','review') or (s='reported_success' and (t is null or t !~ '^[A-Za-z0-9_-]{1,128}$')) or (s='review' and t is not null) then return false; end if;
 update public.sayyeed_first_data_checkout set reported_state=s,vendor_reference=t
 where order_ref=r and reported_state='pending' and checked_at is null;
 return found;
end $$;
create function public.sayyeed_first_data_review(r uuid,outcome text) returns text
language plpgsql security invoker set search_path='' as $$
declare launch public.sayyeed_first_data_checkout; result text;
begin
 if outcome not in ('success','refunded') then return 'invalid'; end if;
 select * into launch from public.sayyeed_first_data_checkout where order_ref=r for update;
 if not found then return 'missing'; end if;
 if launch.checked_at is not null then
  return (select state from public.sayyeed_orders where ref=r);
 end if;
 -- An ambiguous/in-progress provider call may not be resolved immediately.
 if launch.created_at>now()-interval '2 minutes' then return 'waiting'; end if;
 result:=public.sayyeed_settle(r,outcome);
 if result in ('success','refunded') then
  update public.sayyeed_first_data_checkout set checked_at=now() where order_ref=r;
 end if;
 return result;
end $$;
revoke all on function public.sayyeed_first_data_available(),public.sayyeed_first_data_reserve(uuid,uuid,text,text),public.sayyeed_first_data_record(uuid,text,text),public.sayyeed_first_data_review(uuid,text) from public,anon,authenticated;
grant execute on function public.sayyeed_first_data_available(),public.sayyeed_first_data_reserve(uuid,uuid,text,text),public.sayyeed_first_data_record(uuid,text,text),public.sayyeed_first_data_review(uuid,text) to service_role;
notify pgrst,'reload schema';
