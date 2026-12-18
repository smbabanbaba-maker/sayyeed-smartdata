-- Bind Bilal SAK purchases to their provider receipt; never retry an uncertain payment.
alter table public.sayyeed_orders drop constraint sayyeed_orders_service_check;
alter table public.sayyeed_orders add constraint sayyeed_orders_service_check
 check(service in ('Data','Airtime','Smile','Alpha','Kirani'));
alter table public.sayyeed_orders add column if not exists bilal_transid text;
create unique index if not exists sayyeed_orders_bilal_transid on public.sayyeed_orders(bilal_transid) where bilal_transid is not null;
create or replace function public.sayyeed_bilal_record(r uuid, t text, confirmed boolean)
returns text language plpgsql security definer set search_path='' as $$
declare o public.sayyeed_orders;
begin
 select * into strict o from public.sayyeed_orders where ref=r for update;
 if o.service not in ('Smile','Alpha','Kirani') or t is null or t !~ '^[A-Za-z0-9_-]{1,128}$' then raise exception 'invalid receipt'; end if;
 if o.bilal_transid is not null and o.bilal_transid<>t then raise exception 'receipt mismatch'; end if;
 update public.sayyeed_orders set bilal_transid=t where ref=r;
 if confirmed or exists(select 1 from public.sayyeed_bilal_events e where e.provider_transid=t and e.status='success' and (e.service is null or e.service in ('sak',lower(o.service)))) then
 return public.sayyeed_settle(r,'success');
 end if;
 return o.state;
end $$;
revoke all on function public.sayyeed_bilal_record(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.sayyeed_bilal_record(uuid,text,boolean) to service_role;
create or replace function public.sayyeed_bilal_reconcile(t text)
returns void language plpgsql security definer set search_path='' as $$
declare o public.sayyeed_orders;
begin
 select * into o from public.sayyeed_orders where bilal_transid=t and state='pending' for update;
 if found and o.service in ('Smile','Alpha','Kirani') and exists(select 1 from public.sayyeed_bilal_events e where e.provider_transid=t and e.status='success' and (e.service is null or e.service in ('sak',lower(o.service)))) then
 perform public.sayyeed_settle(o.ref,'success');
 end if;
end $$;
revoke all on function public.sayyeed_bilal_reconcile(text) from public,anon,authenticated;
grant execute on function public.sayyeed_bilal_reconcile(text) to service_role;
notify pgrst,'reload schema';