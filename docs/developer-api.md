# SAYYEED SMARTDATA API v1 — draft contract

Status: development only. No live routes or credentials issued yet.

Authentication: Authorization: Bearer <SAYYEED_API_KEY>
Content-Type: application/json

| Method | Route | Purpose |
| --- | --- | --- |
| GET | /api/v1/balance | Reseller's available balance |
| GET | /api/v1/plans | Active reseller catalog |
| POST | /api/v1/data | Purchase data |
| POST | /api/v1/airtime | Purchase airtime |
| GET | /api/v1/transactions/:id | Own transaction status |

Data request example (illustrative IDs, not provider IDs):
```json
{"plan_id":"example-mtn-1gb","mobile_number":"08012345678","client_reference":"order-001"}
```
Require unique client_reference per reseller, with a database uniqueness constraint and atomic wallet reservation. Return existing order for an identical retry; reject changed payloads with same reference. Prices must come from server catalog. Never accept price or owner from caller. Store provider references privately. Return pending on ambiguous provider outcomes; reconcile before retry/refund. Confirm failure before releasing reserved funds. All amounts stored as integer kobo. Authenticate every request; enforce account status, scopes, rate limits, ownership and revocation. API keys must be distinct from upstream provider keys; store hashes only. Sandbox must never call FAIZ or debit real funds.

Before launch: authenticated database, wallet funding webhook verification, durable order processing, provider reconciliation, confirmed reseller terms, tested pricing and abuse controls. No bank transfer or virtual cards until licensed provider and applicable compliance are confirmed.
