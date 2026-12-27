alter table public.sayyeed_alrahuz_webhook_events
  add column if not exists customer_ref text;

alter table public.sayyeed_alrahuz_webhook_events
  drop constraint if exists sayyeed_alrahuz_webhook_events_customer_ref_check;

alter table public.sayyeed_alrahuz_webhook_events
  add constraint sayyeed_alrahuz_webhook_events_customer_ref_check
  check (customer_ref is null or customer_ref ~ '^[A-Za-z0-9_-]{1,128}$');

create index if not exists sayyeed_alrahuz_webhook_events_customer_ref_idx
  on public.sayyeed_alrahuz_webhook_events(customer_ref)
  where customer_ref is not null;
