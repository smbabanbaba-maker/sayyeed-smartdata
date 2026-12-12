create table public.sayyeed_pins (
 uid uuid primary key references auth.users(id), digest text not null,
 attempts int not null default 0, locked_until timestamptz
);
create table public.sayyeed_orders (
 ref uuid primary key, uid uuid not null references auth.users(id),
 service text not null check(service in ('Data','Airtime')), phone text not null,
 network text not null, plan bigint, cost bigint not null check(cost>0),
 state text not null default 'pending' check(state in ('pending','success','refunded')),
 created_at timestamptz not null default now()
);
create index sayyeed_orders_owner on public.sayyeed_orders(uid,created_at desc);
alter table public.sayyeed_pins enable row level security;
alter table public.sayyeed_orders enable row level security;
revoke all on public.sayyeed_pins,public.sayyeed_orders from public,anon,authenticated;
grant select,insert,update on public.sayyeed_pins to service_role;
grant select on public.sayyeed_orders to service_role;

create function public.sayyeed_reserve(u uuid,r uuid,d text,s text,p text,n text,b bigint,k bigint)
returns text language plpgsql security definer set search_path='' as $$
declare pin public.sayyeed_pins; prior public.sayyeed_orders;
begin
 select * into pin from public.sayyeed_pins where uid=u for update;
 if not found then return 'setup'; end if;
 if pin.locked_until>now() then return 'locked'; end if;
 if pin.digest is distinct from d then
 update public.sayyeed_pins set attempts=(attempts+1)%5,
 locked_until=case when attempts>=4 then now()+interval '15 minutes' end where uid=u;
 return 'incorrect';
 end if;
 update public.sayyeed_pins set attempts=0,locked_until=null where uid=u;
 select * into prior from public.sayyeed_orders where ref=r;
 if found then
 if prior.uid<>u or (prior.service,prior.phone,prior.network,prior.plan,prior.cost) is distinct from (s,p,n,b,k) then return 'conflict'; end if;
 return prior.state;
 end if;
 if exists(select 1 from public.sayyeed_orders where uid=u and phone=p and service=s and
 (state='pending' or (state='success' and created_at>now()-interval '60 seconds'))) then return 'duplicate'; end if;
 if k<=0 or k>(select coalesce(sum(amount_kobo),0) from public.sayyeed_wallet_entries where user_id=u) then return 'insufficient'; end if;
 insert into public.sayyeed_orders(ref,uid,service,phone,network,plan,cost) values(r,u,s,p,n,b,k);
 insert into public.sayyeed_wallet_entries(user_id,reference,description,amount_kobo)
 values(u,'order:'||r,s||' • '||n||' • '||p||' • Pending',-k);
 return 'reserved';
end $$;
create function public.sayyeed_settle(r uuid,outcome text)
returns text language plpgsql security definer set search_path='' as $$
declare o public.sayyeed_orders;
begin
 select * into strict o from public.sayyeed_orders where ref=r for update;
 if o.state<>'pending' or outcome not in ('success','refunded') then return o.state; end if;
 if outcome='refunded' then
 insert into public.sayyeed_wallet_entries(user_id,reference,description,amount_kobo)
 values(o.uid,'refund:'||r,o.service||' refund • '||o.phone,o.cost);
 end if;
 update public.sayyeed_wallet_entries set description=o.service||' • '||o.network||' • '||o.phone||' • '||initcap(outcome)
 where reference='order:'||r and user_id=o.uid;
 update public.sayyeed_orders set state=outcome where ref=r;
 return outcome;
end $$;
revoke all on function public.sayyeed_reserve(uuid,uuid,text,text,text,text,bigint,bigint),public.sayyeed_settle(uuid,text) from public,anon,authenticated;
grant execute on function public.sayyeed_reserve(uuid,uuid,text,text,text,text,bigint,bigint),public.sayyeed_settle(uuid,text) to service_role;
notify pgrst,'reload schema';
