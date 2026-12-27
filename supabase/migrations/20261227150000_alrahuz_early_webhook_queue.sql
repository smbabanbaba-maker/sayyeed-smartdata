create table if not exists public.sayyeed_alrahuz_webhook_events (
  ident text primary key check (ident ~ '^[A-Za-z0-9_-]{1,128}$'),
  mobile_number text not null check (mobile_number ~ '^0[789][0-9]{9}$'),
  amount_kobo bigint not null check (amount_kobo > 0),
  status_hint text not null check (status_hint in ('review','success')),
  received_at timestamptz not null default now()
);

alter table public.sayyeed_alrahuz_webhook_events enable row level security;
revoke all on public.sayyeed_alrahuz_webhook_events from public, anon, authenticated;
grant select, insert, update, delete on public.sayyeed_alrahuz_webhook_events to service_role;

create or replace function public.sayyeed_alrahuz_record(
  r uuid,
  t text,
  vendor_id bigint,
  confirmed boolean
) returns text
language plpgsql
security definer
set search_path=''
as $$
declare
  a public.sayyeed_alrahuz_orders;
  outcome text;
  webhook_hint text;
  expected_phone text;
begin
  select * into a
  from public.sayyeed_alrahuz_orders
  where order_ref=r
  for update;

  if not found then return 'pending'; end if;
  if a.checked_at is not null then return a.reported_state; end if;
  if t is null or t !~ '^[A-Za-z0-9_-]{1,128}$'
     or vendor_id is null or vendor_id<=0 then
    return 'pending';
  end if;
  if exists(select 1 from public.sayyeed_alrahuz_orders
            where vendor_reference=t and order_ref<>r)
     or exists(select 1 from public.sayyeed_alrahuz_orders
               where vendor_order_id=vendor_id and order_ref<>r) then
    return 'pending';
  end if;

  select phone into expected_phone
  from public.sayyeed_orders
  where ref=r and service='Data' and state='pending';

  update public.sayyeed_alrahuz_orders
  set vendor_reference=t,vendor_order_id=vendor_id
  where order_ref=r and checked_at is null;

  if expected_phone is not null then
    select status_hint into webhook_hint
    from public.sayyeed_alrahuz_webhook_events
    where ident=t
      and mobile_number=expected_phone
      and amount_kobo=a.supplier_cost
    order by received_at desc
    limit 1;

    if webhook_hint is not null then
      update public.sayyeed_alrahuz_orders
      set reported_state=webhook_hint
      where order_ref=r and checked_at is null;
      delete from public.sayyeed_alrahuz_webhook_events
      where ident=t and mobile_number=expected_phone
        and amount_kobo=a.supplier_cost;
    end if;
  end if;

  if confirmed then
    outcome:=public.sayyeed_settle(r,'success');
    if outcome='success' then
      update public.sayyeed_alrahuz_orders
      set reported_state='success',checked_at=now()
      where order_ref=r;
      return 'success';
    end if;
  end if;
  return 'pending';
end
$$;

revoke all on function public.sayyeed_alrahuz_record(uuid,text,bigint,boolean) from public,anon,authenticated;
grant execute on function public.sayyeed_alrahuz_record(uuid,text,bigint,boolean) to service_role;
notify pgrst,'reload schema';
