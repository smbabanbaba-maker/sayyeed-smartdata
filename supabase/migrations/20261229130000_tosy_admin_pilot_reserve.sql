-- Atomic, owner-only TOSY pilot reservation with server-computed retail price.
create or replace function public.sayyeed_tosy_reserve(
 u uuid,r uuid,d text,p text,n text,b bigint,k bigint,c bigint,live_balance bigint
) returns text language plpgsql security invoker set search_path='' as $$
declare prior public.sayyeed_data_orders; budget bigint; result text; day_spent bigint;
begin
 if u is null or r is null or d is null or p is null or p !~ '^0[789][0-9]{9}$'
   or n<>'MTN' or b<>208 or c<>13800 or k<=c or k>c*2
 then return 'invalid'; end if;
 if live_balance is null or live_balance<c then return 'disabled'; end if;
 perform pg_advisory_xact_lock(717551213);
 select * into prior from public.sayyeed_data_orders where order_ref=r;
 if found then
   if prior.processor<>'tosy' or prior.supplier_cost<>c then return 'duplicate'; end if;
   result:=public.sayyeed_reserve(u,r,d,'Data',p,n,b,k);
   return case when result='conflict' then 'duplicate' else result end;
 end if;
 if exists(select 1 from public.sayyeed_orders where ref=r) then return 'duplicate'; end if;
 if exists(select 1 from public.sayyeed_data_orders where processor='tosy' and checked_at is null) then return 'disabled'; end if;
 select remaining_kobo into budget from public.sayyeed_data_limits where processor='tosy' for update;
 if not found then return 'disabled'; end if;
 if budget=0 then budget:=least(live_balance,1000000); else budget:=least(budget,live_balance); end if;
 if budget<c then return 'disabled'; end if;
 select coalesce(sum(supplier_cost),0) into day_spent
 from public.sayyeed_data_orders
 where processor='tosy'
   and created_at>=date_trunc('day',now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
 if day_spent+c>1000000 then return 'disabled'; end if;
 result:=public.sayyeed_reserve(u,r,d,'Data',p,n,b,k);
 if result='reserved' then
   insert into public.sayyeed_data_orders(order_ref,processor,supplier_cost) values(r,'tosy',c);
 end if;
 return case when result='conflict' then 'duplicate' else result end;
end $$;
revoke all on function public.sayyeed_tosy_reserve(uuid,uuid,text,text,text,bigint,bigint,bigint,bigint) from public,anon,authenticated;
grant execute on function public.sayyeed_tosy_reserve(uuid,uuid,text,text,text,bigint,bigint,bigint,bigint) to service_role;
notify pgrst,'reload schema';
