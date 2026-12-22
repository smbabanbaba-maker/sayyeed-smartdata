-- Independent customer data markup for Tosy and Alrahuz.
-- Faiz is removed from new customer-facing data offers; historical orders remain intact.
create or replace function public.sayyeed_data_reserve(
 u uuid,r uuid,d text,p text,n text,b bigint,k bigint,v text,c bigint,live_balance bigint
) returns text language plpgsql set search_path='' as $$
declare prior public.sayyeed_data_orders; budget bigint; result text; day_spent bigint; expected_price bigint;
begin
 perform 1 from public.sayyeed_pricing_policy where id=1 for share;
 if v <> 'tosy' or p is null or p !~ '^0[789][0-9]{9}$' or n not in ('MTN','AIRTEL','GLO','9MOBILE') or b<=0 or c<=0 or c>1000000 or public.sayyeed_service_open('Data') is distinct from true then return 'invalid'; end if;
 select ceil(c::numeric*(10000+coalesce((overrides->>'Data · Tosy')::int,(overrides->>'Data')::int,global_bps,800))/10000)::bigint into expected_price from public.sayyeed_pricing_policy where id=1;
 if k is distinct from expected_price then return 'price'; end if;
 perform pg_advisory_xact_lock(717551213);
 select * into prior from public.sayyeed_data_orders where order_ref=r;
 if found then
  if (prior.processor,prior.supplier_cost) is distinct from (v,c) then return 'duplicate'; end if;
  result:=public.sayyeed_reserve(u,r,d,'Data',p,n,b,k);
  return case when result='conflict' then 'duplicate' else result end;
 end if;
 if exists(select 1 from public.sayyeed_orders where ref=r) then return 'duplicate'; end if;
 if exists(select 1 from public.sayyeed_data_orders where processor=v and checked_at is null) then return 'disabled'; end if;
 select remaining_kobo into budget from public.sayyeed_data_limits where processor=v for update;
 if not found then return 'disabled'; end if;
 if live_balance is null or live_balance<c then return 'disabled'; end if;
 if budget=0 then budget:=least(live_balance,1000000); else budget:=least(budget,live_balance); end if;
 if budget<c then return 'disabled'; end if;
 select coalesce(sum(supplier_cost),0) into day_spent from public.sayyeed_data_orders where processor=v and created_at>=date_trunc('day',now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
 if day_spent+c>1000000 then return 'disabled'; end if;
 result:=public.sayyeed_reserve(u,r,d,'Data',p,n,b,k);
 if result='reserved' then insert into public.sayyeed_data_orders(order_ref,processor,supplier_cost) values(r,v,c); end if;
 return case when result='conflict' then 'duplicate' else result end;
end $$;
create or replace function public.sayyeed_alrahuz_reserve(
 u uuid,r uuid,d text,s text,p text,n text,b bigint,k bigint,c bigint,live_balance bigint
) returns text language plpgsql security definer set search_path='' as $$
declare result text; expected_price bigint; margin integer;
begin
 perform 1 from public.sayyeed_pricing_policy where id=1 for share;
 perform pg_catalog.pg_advisory_xact_lock(92641023);
 if s not in ('Voice & Internet','Router & MiFi','Smile','Alpha','Kirani','Data','Airtime','Cable TV','Exam PIN','Recharge PIN','Data Card','Data Coupon') or c<=0 or k<=0 or k>1000000 or public.sayyeed_service_open(s) is distinct from true or b<=0 or live_balance<c then return 'disabled'; end if;
 if s='Data' then
  select coalesce((overrides->>'Data · Alrahuz')::int,(overrides->>'Data')::int,global_bps,500) into margin from public.sayyeed_pricing_policy where id=1;
  expected_price:=ceil(c::numeric*(10000+margin)/10000)::bigint;
 else
  expected_price:=public.sayyeed_price(s,c,(c*105+99)/100);
 end if;
 if k is distinct from expected_price then return 'price'; end if;
 if exists(select 1 from public.sayyeed_orders where ref=r) then return 'duplicate'; end if;
 if exists(select 1 from public.sayyeed_alrahuz_orders where checked_at is null or created_at>now()-interval '60 seconds') then return 'disabled'; end if;
 if (select coalesce(sum(o.cost),0) from public.sayyeed_orders o join public.sayyeed_alrahuz_orders a on a.order_ref=o.ref where o.uid=u and o.state<>'refunded' and o.created_at>now()-interval '24 hours')+k>5000000 then return 'disabled'; end if;
 result:=public.sayyeed_reserve(u,r,d,s,p,n,b,k);
 if result='reserved' then insert into public.sayyeed_alrahuz_orders(order_ref,supplier_cost) values(r,c); end if;
 return result;
end $$;
notify pgrst,'reload schema';
