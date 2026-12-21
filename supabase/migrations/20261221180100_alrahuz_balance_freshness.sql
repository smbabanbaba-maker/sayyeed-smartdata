create or replace function public.sayyeed_alrahuz_reserve(u uuid,r uuid,d text,s text,p text,n text,b bigint,k bigint,c bigint,live_balance bigint) returns text language plpgsql security definer set search_path='' as $$
declare result text;
begin
 perform pg_catalog.pg_advisory_xact_lock(92641023);
 if exists(select 1 from public.sayyeed_orders where ref=r) then return 'duplicate'; end if;
 if s not in ('Voice & Internet','Router & MiFi','Smile','Alpha','Kirani') or c<=0 or k<=0 or k>1000000 or k<>(c*105+99)/100 or b<=0 or live_balance<c then return 'disabled'; end if;
 if exists(select 1 from public.sayyeed_alrahuz_orders where checked_at is null or created_at>now()-interval '60 seconds') then return 'disabled'; end if;
 if (select coalesce(sum(o.cost),0) from public.sayyeed_orders o join public.sayyeed_alrahuz_orders a on a.order_ref=o.ref where o.uid=u and o.state<>'refunded' and o.created_at>now()-interval '24 hours')+k>5000000 then return 'disabled'; end if;
 result:=public.sayyeed_reserve(u,r,d,s,p,n,b,k);
 if result='reserved' then insert into public.sayyeed_alrahuz_orders(order_ref,supplier_cost) values(r,c); end if;
 return result;
end $$;
