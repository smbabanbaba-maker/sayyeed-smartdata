-- Store minimal, non-secret provider diagnostics for data-order reconciliation.
alter table public.sayyeed_data_orders
 add column if not exists provider_http_status integer check(provider_http_status is null or provider_http_status between 100 and 599),
 add column if not exists provider_response_state text check(provider_response_state is null or length(provider_response_state)<=32),
 add column if not exists provider_error_code text check(provider_error_code is null or provider_error_code in ('provider_http_error','invalid_json','provider_error','missing_status','missing_provider_reference','unknown_status','network_or_timeout'));
revoke all on public.sayyeed_data_orders from public,anon,authenticated;
grant select,insert,update on public.sayyeed_data_orders to service_role;
