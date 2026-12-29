-- Close only legacy TOSY rows already refunded exactly once.
-- This changes reconciliation metadata only; it never inserts another refund.
update public.sayyeed_data_orders d
set checked_at=coalesce(d.checked_at,now())
from public.sayyeed_orders o
where o.ref=d.order_ref
  and d.processor='tosy'
  and d.checked_at is null
  and o.state='refunded'
  and exists(
    select 1 from public.sayyeed_wallet_entries w
    where w.reference='order:'||o.ref
      and w.user_id=o.uid
      and w.amount_kobo=-o.cost
  )
  and (
    select count(*) from public.sayyeed_wallet_entries w
    where w.reference='refund:'||o.ref
      and w.user_id=o.uid
      and w.amount_kobo=o.cost
  )=1;
