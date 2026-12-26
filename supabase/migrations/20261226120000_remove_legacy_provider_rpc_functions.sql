-- Legacy provider RPC functions are retired. Historical order and wallet tables are intentionally retained.
drop function if exists public.sayyeed_alrahuz_data_review(uuid,text);
drop function if exists public.sayyeed_alrahuz_deliver(uuid,text,jsonb);
drop function if exists public.sayyeed_alrahuz_record(uuid,text,boolean);
drop function if exists public.sayyeed_alrahuz_reserve(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint);
drop function if exists public.sayyeed_bilal_reconcile(text);
drop function if exists public.sayyeed_bilal_record(uuid,text,boolean);
drop function if exists public.sayyeed_credit_nomba(text,text,text,bigint);
drop function if exists public.sayyeed_faiz_claim_lookup(uuid);
