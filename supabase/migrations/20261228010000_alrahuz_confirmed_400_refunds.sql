-- Only a confirmed ALRAHUZ HTTP 400 rejection may trigger an automatic refund.
-- The row lock, order-state check and unique refund:<order-ref> ledger entry make
-- repeated calls safe. Timeouts, 5xx, malformed responses and unsigned webhooks
-- never call this function.
alter table public.sayyeed_alrahuz_orders
  add column if not exists provider_http_status integer,
  add column if not exists provider_error text;

alter table public.sayyeed_alrahuz_orders
  drop constraint if exists sayyeed_alrahuz_orders_reported_state_check;

alter table public.sayyeed_alrahuz_orders
  add constraint sayyeed_alrahuz_orders_reported_state_check
  check (reported_state in ('review','success','failed'));

create or replace function public.sayyeed_alrahuz_fail(
  r uuid,
  http_status integer,
  provider_error text
) returns text
language plpgsql
security definer
set search_path=''
as $$
declare
  a public.sayyeed_alrahuz_orders;
  o public.sayyeed_orders;
  result text;
  reason text;
begin
  if http_status is distinct from 400 then return 'pending'; end if;
  reason:=left(coalesce(nullif(btrim(provider_error),''),'ALRAHUZ rejected the purchase (HTTP 400).'),1000);

  select * into a
  from public.sayyeed_alrahuz_orders
  where order_ref=r
  for update;

  if not found then return 'pending'; end if;

  if a.checked_at is not null then
    if a.reported_state='failed' then return 'refunded'; end if;
    return a.reported_state;
  end if;

  select * into o
  from public.sayyeed_orders
  where ref=r and service='Data'
  for update;

  if not found then return 'pending'; end if;
  if o.state='refunded' then
    update public.sayyeed_alrahuz_orders
      set reported_state='failed',provider_http_status=400,
          provider_error=reason,checked_at=coalesce(checked_at,now())
      where order_ref=r;
    return 'refunded';
  end if;
  if o.state<>'pending' then return o.state; end if;

  result:=public.sayyeed_settle(r,'refunded');
  if result='refunded' then
    update public.sayyeed_alrahuz_orders
      set reported_state='failed',provider_http_status=400,
          provider_error=reason,checked_at=now()
      where order_ref=r;
    return 'refunded';
  end if;

  return 'pending';
end
$$;

revoke all on function public.sayyeed_alrahuz_fail(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.sayyeed_alrahuz_fail(uuid,integer,text) to service_role;
notify pgrst,'reload schema';
