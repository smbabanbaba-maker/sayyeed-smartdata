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
