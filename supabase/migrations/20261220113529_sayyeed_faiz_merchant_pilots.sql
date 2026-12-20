-- Extend durable owner-only pilot claims; existing rows/grants/RLS unchanged.
alter table public.sayyeed_faiz_operator_pilots
 drop constraint sayyeed_faiz_operator_pilots_kind_check,
 drop constraint sayyeed_faiz_operator_pilots_amount_kobo_check,
 drop constraint sayyeed_faiz_operator_pilots_fee_kobo_check,
 add constraint sayyeed_faiz_operator_pilots_kind_check check(kind in ('nin','transfer','data','airtime','sms','exam','electricity','validation')),
 add constraint sayyeed_faiz_operator_pilots_amount_kobo_check check(amount_kobo between 0 and 1000000),
 add constraint sayyeed_faiz_operator_pilots_fee_kobo_check check(fee_kobo between 0 and 1000000),
 add constraint sayyeed_faiz_operator_pilots_total_check check(amount_kobo+fee_kobo<=1000000 and (kind not in ('nin','transfer') or amount_kobo+fee_kobo<=10000));
