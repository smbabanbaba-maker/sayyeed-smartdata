# Faiz Data and Airtime rollout

The operator provided the purchase contract for both products. Requests use
`Authorization: Bearer <API key>` and `Content-Type: application/json`.

- Data: POST `/api/data/`, body with numeric `network` and `plan`, and string `mobile_number`.
- Airtime: POST `/api/topup/`, body with string `network`, numeric `amount`, and string `phone`.
- Data reports `status`, `plan`, `reference`, `phone`; airtime reports `status` and `transaction_id`.
- Errors report `status: error` and a message. An error alone is not proof that the vendor did not debit or deliver.
- The airtime network table lists both 9MOBILE and ETISALAT and omits Airtel; require authoritative current network mapping for each service.

The adapter in `lib/faiz-purchase.ts` prepares these exact request contracts and classifies reported receipts. It makes no paid calls. Tosy Data is unchanged. Faiz Data and Faiz Airtime require real vendor pricing before showing available offers and enabling checkout. No sample plan or price is used as production inventory.

Required from Faiz:
1. Current Data plan catalog: network ID, plan ID, name/size, category, validity, API price, currency and availability. Prefer the documented read-only GET endpoint and response example, or a verified price table.
2. Airtime network mapping and API cost/discount for each network.
3. Transaction-status/requery and reconciliation contract, including final success/failure, uncertain outcomes, vendor references, idempotency support, and cost.

Then configure live price sourcing, verify one authorized operator order, reserve wallet funds atomically, store correlation IDs, and settle only after verified delivery. Never automatically retry, refund, or change providers after a potentially submitted order with uncertain outcome. No public Faiz payment checkout is enabled by these changes.
