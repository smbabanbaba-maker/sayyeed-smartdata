-- Exact TOSY provider identity and single-submit guard for the owner-only pilot.
alter table public.sayyeed_data_orders
  add column if not exists provider_order_id bigint,
  add column if not exists provider_ident text,
  add column if not exists submission_started_at timestamptz,
  add column if not exists verified_provider_status text,
  add column if not exists verified_at timestamptz;

create unique index if not exists sayyeed_data_tosy_provider_order_id_uq
  on public.sayyeed_data_orders(provider_order_id)
  where processor='tosy' and provider_order_id is not null;
create unique index if not exists sayyeed_data_tosy_provider_ident_uq
  on public.sayyeed_data_orders(provider_ident)
  where processor='tosy' and provider_ident is not null;

create or replace function public.sayyeed_tosy_start_submission(r uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.sayyeed_data_orders
 set submission_started_at=now()
 where order_ref=r and processor='tosy' and checked_at is null
   and submission_started_at is null and provider_order_id is null;
 return found;
end $$;

create or replace function public.sayyeed_tosy_attach_provider(r uuid, provider_id bigint, ident text)
returns text language plpgsql security invoker set search_path='' as $$
declare current_row public.sayyeed_data_orders;
begin
 if provider_id is null or provider_id<=0 or ident is null or ident !~ '^[-A-Za-z0-9_]{1,128}$' then return 'invalid'; end if;
 select * into current_row from public.sayyeed_data_orders where order_ref=r and processor='tosy' for update;
 if not found then return 'missing'; end if;
 if current_row.checked_at is not null then return 'closed'; end if;
 if current_row.provider_order_id is not null then
   return case when current_row.provider_order_id=provider_id and current_row.provider_ident=ident then 'existing' else 'conflict' end;
 end if;
 if exists(select 1 from public.sayyeed_data_orders where processor='tosy' and (provider_order_id=provider_id or provider_ident=ident) and order_ref<>r) then return 'conflict'; end if;
 update public.sayyeed_data_orders set provider_order_id=provider_id,provider_ident=ident
 where order_ref=r and processor='tosy' and checked_at is null and provider_order_id is null;
 return case when found then 'attached' else 'conflict' end;
end $$;

create or replace function public.sayyeed_tosy_verify_and_settle(
 r uuid, provider_id bigint, ident text, network_id integer, plan_id bigint,
 phone text, amount_kobo bigint, provider_status text
) returns text language plpgsql security invoker set search_path='' as $$
declare data_row public.sayyeed_data_orders; order_row public.sayyeed_orders;
 normalized text; outcome text; expected_network integer;
begin
 normalized:=lower(trim(coalesce(provider_status,'')));
 if normalized in ('success','successful','completed','complete') then outcome:='success';
 elsif normalized in ('failed','fail','failure','reversed','refunded') then outcome:='refunded';
 else return 'pending'; end if;

 select * into data_row from public.sayyeed_data_orders where order_ref=r and processor='tosy' for update;
 if not found then return 'missing'; end if;
 select * into order_row from public.sayyeed_orders where ref=r for update;
 if not found or order_row.service<>'Data' then return 'mismatch'; end if;
 expected_network:=case order_row.network when 'MTN' then 1 when 'GLO' then 2 when '9MOBILE' then 3 when 'AIRTEL' then 4 else null end;

 if data_row.checked_at is not null then
   return case when order_row.state='success' then 'success' when order_row.state='refunded' then 'refunded' else 'review' end;
 end if;
 if data_row.provider_order_id is distinct from provider_id
   or data_row.provider_ident is distinct from ident
   or expected_network is distinct from network_id
   or order_row.plan is distinct from plan_id
   or order_row.phone is distinct from phone
   or data_row.supplier_cost is distinct from amount_kobo
   or provider_id is null or provider_id<=0
   or ident is null or ident !~ '^[-A-Za-z0-9_]{1,128}$'
 then return 'mismatch'; end if;

 update public.sayyeed_data_orders
 set verified_provider_status=normalized,verified_at=now()
 where order_ref=r and processor='tosy' and checked_at is null;

 outcome:=public.sayyeed_settle(r,outcome);
 if outcome in ('success','refunded') then
   update public.sayyeed_data_orders
   set reported_state=case when outcome='success' then 'reported_success' else 'review' end,
       checked_at=now()
   where order_ref=r and processor='tosy' and checked_at is null;
 end if;
 return outcome;
end $$;

-- Prevent the legacy review RPC from refunding or settling a TOSY order
-- without the exact provider identity check above.
create or replace function public.sayyeed_data_review(r uuid,outcome text) returns text
language plpgsql security invoker set search_path='' as $$
declare launch public.sayyeed_data_orders; result text;
begin
 if outcome not in ('success','refunded') then return 'invalid'; end if;
 select * into launch from public.sayyeed_data_orders where order_ref=r for update;
 if not found then return 'missing'; end if;
 if launch.checked_at is not null then return (select state from public.sayyeed_orders where ref=r); end if;
 if launch.processor='tosy' then
   if launch.verified_at is null or launch.verified_provider_status is null then return 'unverified'; end if;
   if outcome='success' and launch.verified_provider_status not in ('success','successful','completed','complete') then return 'unverified'; end if;
   if outcome='refunded' and launch.verified_provider_status not in ('failed','fail','failure','reversed','refunded') then return 'unverified'; end if;
 end if;
 if launch.created_at>now()-interval '2 minutes' then return 'waiting'; end if;
 result:=public.sayyeed_settle(r,outcome);
 if result in ('success','refunded') then update public.sayyeed_data_orders set checked_at=now() where order_ref=r; end if;
 return result;
end $$;

revoke all on function public.sayyeed_tosy_start_submission(uuid),
 public.sayyeed_tosy_attach_provider(uuid,bigint,text),
 public.sayyeed_tosy_verify_and_settle(uuid,bigint,text,integer,bigint,text,bigint,text)
 from public,anon,authenticated;
grant execute on function public.sayyeed_tosy_start_submission(uuid),
 public.sayyeed_tosy_attach_provider(uuid,bigint,text),
 public.sayyeed_tosy_verify_and_settle(uuid,bigint,text,integer,bigint,text,bigint,text)
 to service_role;
revoke all on function public.sayyeed_data_review(uuid,text) from public,anon,authenticated;
grant execute on function public.sayyeed_data_review(uuid,text) to service_role;
notify pgrst,'reload schema';
