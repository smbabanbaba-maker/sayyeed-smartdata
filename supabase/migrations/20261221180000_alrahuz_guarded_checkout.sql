create table public.sayyeed_alrahuz_orders (
 order_ref uuid primary key references public.sayyeed_orders(ref),
 supplier_cost bigint not null check(supplier_cost>0),
 vendor_reference text unique,
 reported_state text not null default 'review' check(reported_state in ('review','success')),
 checked_at timestamptz,
 created_at timestamptz not null default now()
);
alter table public.sayyeed_alrahuz_orders enable row level security;
revoke all on public.sayyeed_alrahuz_orders from public,anon,authenticated;
grant select,insert,update on public.sayyeed_alrahuz_orders to service_role;
alter table public.sayyeed_orders drop constraint sayyeed_orders_service_check;
alter table public.sayyeed_orders add constraint sayyeed_orders_service_check check(service in ('Data','Airtime','Smile','Alpha','Kirani','Voice & Internet','Router & MiFi'));
create function public.sayyeed_alrahuz_reserve(u uuid,r uuid,d text,s text,p text,n text,b bigint,k bigint,c bigint,live_balance bigint) returns text language plpgsql security definer set search_path='' as $$
declare result text;
begin
 perform pg_catalog.pg_advisory_xact_lock(92641023);
 if exists(select 1 from public.sayyeed_orders where ref=r) then return 'duplicate'; end if;
 if s not in ('Voice & Internet','Router & MiFi','Smile','Alpha','Kirani') or c<=0 or k<=0 or k>1000000 or k<>(c*105+99)/100 or b<=0 or live_balance<c then return 'disabled'; end if;
 if exists(select 1 from public.sayyeed_alrahuz_orders where checked_at is null) then return 'disabled'; end if;
 if (select coalesce(sum(o.cost),0) from public.sayyeed_orders o join public.sayyeed_alrahuz_orders a on a.order_ref=o.ref where o.uid=u and o.state<>'refunded' and o.created_at>now()-interval '24 hours')+k>5000000 then return 'disabled'; end if;
 result:=public.sayyeed_reserve(u,r,d,s,p,n,b,k);
 if result='reserved' then insert into public.sayyeed_alrahuz_orders(order_ref,supplier_cost) values(r,c); end if;
 return result;
end $$;
revoke all on function public.sayyeed_alrahuz_reserve(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint) from public,anon,authenticated;
grant execute on function public.sayyeed_alrahuz_reserve(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint) to service_role;
create function public.sayyeed_alrahuz_record(r uuid,t text,confirmed boolean) returns text language plpgsql security definer set search_path='' as $$
declare a public.sayyeed_alrahuz_orders; outcome text;
begin
 select * into a from public.sayyeed_alrahuz_orders where order_ref=r for update;
 if not found then return 'pending'; end if;
 if a.checked_at is not null then return a.reported_state; end if;
 if t is not null and exists(select 1 from public.sayyeed_alrahuz_orders where vendor_reference=t and order_ref<>r) then return 'pending'; end if;
 update public.sayyeed_alrahuz_orders set vendor_reference=t where order_ref=r;
 if confirmed and t is not null then
  outcome:=public.sayyeed_settle(r,'success');
  if outcome='success' then update public.sayyeed_alrahuz_orders set reported_state='success',checked_at=now() where order_ref=r;return 'success'; end if;
 end if;
 return 'pending';
end $$;
revoke all on function public.sayyeed_alrahuz_record(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.sayyeed_alrahuz_record(uuid,text,boolean) to service_role;
