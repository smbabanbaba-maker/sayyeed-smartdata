-- Refund only after the ALRAHUZ order lookup confirms the exact order is failed.
-- This handles the provider's HTTP 201 + Status=failed response without trusting
-- an unverified purchase response or refunding an unrelated order.
create or replace function public.sayyeed_alrahuz_fail_verified(
  r uuid,
  http_status integer,
  provider_status text,
  provider_order_id bigint,
  provider_ident text,
  customer_ref text,
  network_id integer,
  plan_id bigint,
  mobile_number text,
  amount_kobo bigint,
  failure_detail text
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
  if lower(coalesce(provider_status,'')) <> 'failed'
     or http_status < 200 or http_status >= 300
     or provider_order_id is null or provider_order_id <= 0
     or provider_ident is null or provider_ident !~ '^[A-Za-z0-9_-]{1,128}$'
     or customer_ref is distinct from r::text
     or network_id is null or plan_id is null
     or mobile_number is null or amount_kobo is null then
    return 'pending';
  end if;

  select * into a from public.sayyeed_alrahuz_orders
   where order_ref=r for update;
  if not found then return 'pending'; end if;
  if a.checked_at is not null then
    if a.reported_state='failed' then return 'refunded'; end if;
    return a.reported_state;
  end if;

  select * into o from public.sayyeed_orders
   where ref=r and service='Data' for update;
  if not found then return 'pending'; end if;
  if o.state='refunded' then
    update public.sayyeed_alrahuz_orders
      set reported_state='failed',provider_http_status=http_status,
          provider_error=left(coalesce(nullif(btrim(failure_detail),''),'ALRAHUZ confirmed failed status.'),1000),
          vendor_order_id=provider_order_id,vendor_reference=provider_ident,checked_at=now()
      where order_ref=r;
    return 'refunded';
  end if;
  if o.state<>'pending' then return o.state; end if;

  -- All supplier identifiers and purchase attributes must match our reserved order.
  if a.expected_network_id is distinct from network_id
     or a.expected_plan_id is distinct from plan_id
     or a.supplier_cost is distinct from amount_kobo
     or o.phone is distinct from mobile_number
     or exists(select 1 from public.sayyeed_alrahuz_orders
               where order_ref<>r and (vendor_order_id=provider_order_id or vendor_reference=provider_ident)) then
    return 'pending';
  end if;

  result:=public.sayyeed_settle(r,'refunded');
  if result='refunded' then
    update public.sayyeed_alrahuz_orders
      set reported_state='failed',provider_http_status=http_status,
          provider_error=left(coalesce(nullif(btrim(failure_detail),''),'ALRAHUZ confirmed failed status.'),1000),
          vendor_order_id=provider_order_id,vendor_reference=provider_ident,checked_at=now()
      where order_ref=r;
    return 'refunded';
  end if;
  return 'pending';
end
$$;

revoke all on function public.sayyeed_alrahuz_fail_verified(uuid,integer,text,bigint,text,text,integer,bigint,text,bigint,text) from public,anon,authenticated;
grant execute on function public.sayyeed_alrahuz_fail_verified(uuid,integer,text,bigint,text,text,integer,bigint,text,bigint,text) to service_role;
notify pgrst,'reload schema';
