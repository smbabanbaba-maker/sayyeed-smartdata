# Faiz Data and Airtime rollout

The operator provided the purchase contract for both products. Requests use
`Authorization: Bearer <API key>` and `Content-Type: application/json`.

- Data: POST `/api/data/`, body with numeric `network` and `plan`, and string `mobile_number`.
- Airtime: POST `/api/topup/`, body with string `network`, numeric `amount`, and string `phone`.
- Data reports `status`, `plan`, `reference`, `phone`; airtime reports `status` and `transaction_id`.
- Errors report `status: error` and a message. An error alone is not proof that the vendor did not debit or deliver.
- The airtime network table lists both 9MOBILE and ETISALAT and omits Airtel; require authoritative current network mapping for each service.

The adapter in `lib/faiz-purchase.ts` prepares these exact request contracts and classifies reported receipts. It makes no paid calls. Tosy Data is unchanged. The operator supplied 59 Faiz data plans on 20 Dec 2026 (39 MTN, 3 Glo, 2 9mobile, 15 Airtel). The dated list is now available for browsing, with the existing Tosy-style flat NGN 80 markup. The API returns no wholesale price and no purchasable quote. If a verified live GET catalog is later configured, it takes precedence; otherwise the snapshot is explicitly labeled as listed prices, not live. Airtime pricing is still missing. No sample plan or price is used as production inventory.

Required from Faiz:
1. Confirm numeric data network IDs for each provider (especially Airtel and 9mobile), actual API account costs and availability; share a documented read-only GET price endpoint plus response example for automatic updates. The plan table groups carriers by name but does not supply their numeric network IDs.
2. Airtime network mapping and API cost/discount for each network.
3. Transaction-status/requery and reconciliation contract, including final success/failure, uncertain outcomes, vendor references, idempotency support, and cost.

Then configure live price sourcing, verify one authorized operator order, reserve wallet funds atomically, store correlation IDs, and settle only after verified delivery. Never automatically retry, refund, or change providers after a potentially submitted order with uncertain outcome. No public Faiz payment checkout is enabled by these changes.

## Additional documented services (20 Dec 2026)
Read from the authenticated Developer Hub after the operator unlocked the account.
The Services > Service Pricing and Exam Hub screens list actual reference prices;
these are not verified API wholesale prices or available checkout quotes.

| Service | POST path | Visible Faiz pricing |
|---|---|---|
| Airtime | /api/topup/ | MTN 10%, Airtel 20%, Glo/9mobile 50% listed charges; confirm meaning and carrier IDs |
| Data | /api/data/ | 59 operator-supplied plans |
| Electricity | /api/electric/ | NGN 50 fee |
| Bank transfer | /api/transfer/ | NGN 25 fee |
| Bulk SMS | /api/bulksms/ | NGN 6 per unit |
| Exam | /api/exams/ | Six listed product prices, actual card-type IDs absent |
| KYC | /api/verify/ | NGN 30 fee; documented NIN action only; BVN body missing |
| Virtual cards | /api/card/ | 3% creation, 2% funding; only fund_card body shown |
| Service validation | /api/validate/ | No price displayed |
| Airtime to cash | /api/a2c/ | NGN 50 fee; conversion rate and authorization flow missing |

`lib/faiz-services.ts` implements pure builders for the seven newly documented
request bodies that do not require SIM PIN handling. No outbound purchase,
identity query, card issuance, money movement or SMS send is implemented.
The API guide describes A2C submit with SIM PIN, so that flow is documented but
not collected or transmitted. The sample transaction success messages are not
a reliable reconciliation contract. No real NIN/BVN, SIM PIN, card details,
password, token, vendor API key or user information is stored in this change.

The nine new reference categories appear in their existing service tiles,
with the Faiz price list clearly marked reference only. Existing Bilal Exam
and Airtime to Cash can still be browsed in the same view; Tosy data, existing
provider routing and Paystack wallet flows are unchanged. No public payment
button or KYC upgrade is enabled. The reference endpoint is
GET /api/faiz/services?service=<category>.

## Operator-only KYC and transfer pilot
Migration 20261220112659 creates a private per-operator bank lookup quota and
one-shot pilot claims. No NIN, phone, beneficiary account number or name is
stored in those tables. Bank name resolution uses Paystack in production, not
Faiz, with the existing PAYSTACK_OPERATOR_USER_ID. No EL SAYYEED wallet debits
or tier upgrades are part of this pilot.

Paid calls to Faiz remain disabled until confirmed with the provider:
- FAIZ_KYC_PILOT_ENABLED=true and FAIZ_KYC_PILOT_FEE_KOBO (actual API cost).
- FAIZ_TRANSFER_PILOT_ENABLED=true, FAIZ_TRANSFER_PILOT_FEE_KOBO (actual API
  cost), FAIZ_TRANSFER_PILOT_BANK_CODE (one verified compatible Paystack/Faiz
  bank code). Exact amount plus fee must not exceed 10000 kobo.
- Only one call per kind per operator is possible; pending/review states
  block every repeat. Provider-reported success is not independent settlement.
  Confirm in provider dashboard. Transfer fee and NIN data-processing
  authorization must be verified before enabling. Public use is not enabled.

## Real operator MTN data test and additional adapters (20 Dec 2026)
The authenticated Developer Hub lists plan 213 (MTN 75 MB, one day, NGN 85).
The Faiz Data Hub MTN Gifting screen independently displays the same price and
product. The documented data example maps network 1 to MTN. Faiz balance at
inspection was NGN 103.17. The application now offers one real operator test
for this plan, charged by Faiz to the merchant float, not EL SAYYEED's
customer wallet. The operator selects their own number and explicitly
confirms the quoted cost before POST. Quote expires 22 Dec 2026 00:00 WAT.
Set FAIZ_DATA_PILOT_DISABLED=true to turn this off earlier. It is not a
live price guarantee: Faiz can reject or report a different outcome; no
automatic retries, refunds, or customer wallet credit/debit occur.

The new route /api/faiz/merchant uses existing operator auth, server-owned
quotes, and the unique pilot table to ensure one request per service. Only
provider-reported state and safe reference are stored. A failed or unclear
response needs review. Data delivery must be confirmed by the operator.
Other completed request adapters require expressly confirmed API offers in
FAIZ_MERCHANT_PILOT_OFFERS and are disabled until confirmed. Electricity and
exam submission remain blocked pending actual validation and secure token/PIN
delivery. Virtual cards and A2C still require additional issuance and
provider-owned authorization contracts respectively. Public purchases remain
disabled. MTN data plan is a time-limited pilot, not automatic catalog pricing.

## Branded customer catalogue
Customer service directory no longer uses upstream supplier names or pilot
labels. Mobile Data combines the two previously selected catalogues into
one read-only set of network-branded retail plans, using public UI ordinals,
not upstream product IDs. Cable packages use indicative retail prices.
Selected service pages are visible to all signed-in customers independently
of pilot eligibility and provider configuration. Private service checks
are accessible only through Settings > Service management for the authorized
operator. Existing provider routing and payment controls remain intact.
No live customer wallet order or merchant pilot was recorded at deployment
review; therefore no unverified public checkout was enabled. Wallet
history displays internal transaction IDs instead of supplier-specific
reference prefixes, preserving the original ledger and reconciliation data.
Processor/bank names are retained where necessary for explicit privacy
consent, actual bank identity and authorized private operations.

## Customer checkout (20 December 2026)

- Public signed-in, verified-email Tier 1 data checkout: MTN 75 MB / 1 day, ₦165 wallet payment, current listed supplier amount ₦85 (plan 213). Quote expires at midnight 22 December Africa/Lagos; the existing supplier data kill switch and CUSTOMER_DATA_LAUNCH_DISABLED can disable it sooner.
- One global order only. The database reserves and debits with the existing PIN, atomically locks the slot, and disallows the previous parallel merchant data pilot. Unknown responses never trigger an automatic retry or refund.
- A provider response is evidence, not proof of delivery; customer transaction stays pending, and the merchant must verify the exact delivery or definitive failure before settling the wallet order via Settings → Service management → Mobile data. No live paid test was sent by the assistant.
- The remaining service catalogs and funding permissions are unchanged; no general availability or confirmed settlement is claimed.
- Local TypeScript, production build, and database tests passed; migration verified with launch slot available and public reserve/review permissions denied.

## Multi-plan customer checkout (20 Dec 2026, second rollout)

- Candidate quotes: 77 total (MTN Faiz plans priced <= NGN 10,000, plus Tosy plans verified against the dated account plan IDs and matching public price, size, and monthly validity). Non-MTN Faiz network IDs and mismatched Tosy validity stay closed. Prices expire 22 Dec at midnight Lagos; fresh quotes are required afterwards.
- Customer picker shows network, data plan, retail price, recipient and wallet/PIN checkout. It never exposes processor names, upstream IDs or wholesale prices. The internal SKU is an HMAC.
- Faiz initial spending ceiling NGN 103.17 is based on previous observed balance, not a live balance assertion; owner can update it after checking the actual provider wallet. Tosy purchases require a currently parsed authenticated wallet balance. A missing/ambiguous balance disables the corresponding checkout. Daily supplier spend capped at NGN 10,000, one unresolved order per processor, repeat after reconciliation. No supplier fallback/retry.
- New private order records preserve processor correlation and pending state. Owner checks exact provider receipt and actual delivery/failure in Service management before settlement/refund. Prior pilot rows are retained, first-slot reservation retired. No paid test by assistant.
- User reported delivery, but production ledger and app both showed NGN 495 and no purchase record at time of inspection; no earlier transaction was invented, settled or refunded.
- Local SQL tests, full npm test and build pass; live migration verified, no anon/authenticated reserve or review permission.

## Business overview and price refresh (20 December 2026)

- Settings → Service management now starts at a private, read-only Business overview. It reports exact account/order/review counts and sums over the latest 100 deposit/order records, clearly labeled; quoted gross margin is limited to reconciled orders with a recorded supplier quote. It is not actual net profit. No personal identity, bank account number, secret, or full recipient number is returned by this endpoint.
- Customers see their own bank deposits awaiting review in wallet history, separate from credited balances. No new automatic funds release or refund is enabled.
- Checkout can use fresh, documented API GET price catalogs for both suppliers. Existing FAIZ_CATALOG_CONFIG and optional TOSY_CATALOG_CONFIG use the data mapping format (see lib/faiz-data.ts). Configure only after reviewing the provider's actual contract. Each offer must match a previously verified product ID, carrier, category, bundle and validity. Conflicting duplicate rows fail closed. Keep markupKobo=8000 (the current retail policy). Checkout re-fetches with no cache to reject price changes, missing offers or incompatible response schemas. Dated snapshots still expire normally; no extension or guessed live endpoint.
- The public DVA/KYC/transfer and other payment gates remain unchanged pending merchant-specific authorization, verified fees, successful receipt checks, and supported status/reconciliation contracts. No real payment is initiated by this release.
