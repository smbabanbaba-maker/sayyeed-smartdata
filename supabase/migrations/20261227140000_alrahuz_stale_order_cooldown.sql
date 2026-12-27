create or replace function public.sayyeed_alrahuz_reserve(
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
 -- Keep the 60-second checkout cooldown, but do not let an old unresolved
 -- order permanently block every future ALRAHUZ purchase.
 if exists(select 1 from public.sayyeed_alrahuz_orders where created_at>now()-interval '60 seconds') then return 'disabled'; end if;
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
notify pgrst,'reload schema';
