alter table public.sayyeed_alrahuz_orders
  add column if not exists vendor_order_id bigint,
  add column if not exists expected_network_id integer,
  add column if not exists expected_plan_id bigint;
create unique index if not exists sayyeed_alrahuz_vendor_order_id_uq
  on public.sayyeed_alrahuz_orders(vendor_order_id) where vendor_order_id is not null;

drop function if exists public.sayyeed_alrahuz_reserve(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint);
create function public.sayyeed_alrahuz_reserve(
 u uuid,r uuid,d text,s text,p text,n text,b bigint,k bigint,c bigint,
 live_balance bigint,network_id integer
) returns text language plpgsql security definer set search_path='' as $$
declare result text;
begin
 perform pg_catalog.pg_advisory_xact_lock(92641023);
 if exists(select 1 from public.sayyeed_orders where ref=r) then return 'duplicate'; end if;
 if s not in ('Voice & Internet','Router & MiFi','Smile','Alpha','Kirani','Data')
   or c<=0 or k<=0 or k>1000000 or k<>(c*105+99)/100
   or b<=0 or live_balance<c or network_id<=0 then return 'disabled'; end if;
 if exists(select 1 from public.sayyeed_alrahuz_orders where checked_at is null or created_at>now()-interval '60 seconds') then return 'disabled'; end if;
 if (select coalesce(sum(o.cost),0) from public.sayyeed_orders o join public.sayyeed_alrahuz_orders a on a.order_ref=o.ref where o.uid=u and o.state<>'refunded' and o.created_at>now()-interval '24 hours')+k>5000000 then return 'disabled'; end if;
 result:=public.sayyeed_reserve(u,r,d,s,p,n,b,k);
 if result='reserved' then
   insert into public.sayyeed_alrahuz_orders(order_ref,supplier_cost,expected_network_id,expected_plan_id)
   values(r,c,network_id,b);
 end if;
 return result;
end $$;
revoke all on function public.sayyeed_alrahuz_reserve(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint,integer) from public,anon,authenticated;
grant execute on function public.sayyeed_alrahuz_reserve(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint,integer) to service_role;

drop function if exists public.sayyeed_alrahuz_record(uuid,text,boolean);
create function public.sayyeed_alrahuz_record(r uuid,t text,vendor_id bigint,confirmed boolean) returns text
language plpgsql security definer set search_path='' as $$
declare a public.sayyeed_alrahuz_orders; outcome text;
begin
 select * into a from public.sayyeed_alrahuz_orders where order_ref=r for update;
 if not found then return 'pending'; end if;
 if a.checked_at is not null then return a.reported_state; end if;
 if t is null or t !~ '^[A-Za-z0-9_-]{1,128}$' or vendor_id is null or vendor_id<=0 then return 'pending'; end if;
 if exists(select 1 from public.sayyeed_alrahuz_orders where vendor_reference=t and order_ref<>r)
   or exists(select 1 from public.sayyeed_alrahuz_orders where vendor_order_id=vendor_id and order_ref<>r) then return 'pending'; end if;
 update public.sayyeed_alrahuz_orders set vendor_reference=t,vendor_order_id=vendor_id
 where order_ref=r and checked_at is null;
 if confirmed then
   outcome:=public.sayyeed_settle(r,'success');
   if outcome='success' then
     update public.sayyeed_alrahuz_orders set reported_state='success',checked_at=now() where order_ref=r;
     return 'success';
   end if;
 end if;
 return 'pending';
end $$;
revoke all on function public.sayyeed_alrahuz_record(uuid,text,bigint,boolean) from public,anon,authenticated;
grant execute on function public.sayyeed_alrahuz_record(uuid,text,bigint,boolean) to service_role;
notify pgrst,'reload schema';
