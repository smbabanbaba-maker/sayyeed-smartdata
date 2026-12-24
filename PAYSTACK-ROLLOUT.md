# EL SAYYEED SUB — Paystack DVA integration

This branch is for review, not an activated payment system. The existing Nomba route and wallet ledger are preserved. Paystack account numbers are not sent to clients until transfer permission is explicitly configured. DVA requests require a verified email, valid full name/phone, customer consent and provider availability. The app lets each user select Wema Bank or Titan Bank; the selected provider is saved with the user's consent and used only if that provider is available. It does not silently switch to a different bank. This implementation does not collect BVNs or identity documents.

## Before enabling live deposits

1. Confirm with Paystack that this merchant may use basic account assignment without additional customer identity validation. If validation is mandatory, implement its compliant secure flow before enabling; do not set the basic approval flag.
2. Review the migration and execute npm test on an isolated database. The new tests use synthetic data and a local PGlite database. No real transfers are made by automated tests.
3. Confirm available DVA providers in the Paystack merchant account and agree on fee allocation and provider-approved transfer and daily limits. A staffed reconciliation workflow for manual-review payments, missing notifications, reversed/disputed payments, and additional velocity controls is a launch prerequisite.
4. Run a preview build without production secrets or production database credentials. After review, apply the additive migration in the intended Supabase project and check privileges/advisors. Keep production feature flags off until a controlled pilot is approved.
5. Configure https://elsayyeedsub.com.ng/api/paystack/webhook in the Paystack live dashboard. Check for an existing webhook before replacing it. Prefer a separate live signing secret and the modern Paystack-Signature header; the implementation verifies timestamped signatures with a five-minute tolerance, supports key rotation, and also supports the legacy X-Paystack-Signature only when no signing secret is configured.
6. Enable only a single authorized operator. Confirm account assignment, correct bank, repeated lookup, webhook receipt, and correct wallet credit/history. A real nominal test transfer requires the owner's authorization; no automatic test charge. Replay the same event to confirm the balance does not increase twice. Verify failure, mismatched user, pending account and manual-review cases.
7. Only after pilot and reconciliation controls pass, enable public funding.

## Server-only Vercel configuration

Do not commit secrets or expose them via NEXT_PUBLIC_.

| Variable | Purpose |
|---|---|
| PAYSTACK_SECRET_KEY | Existing live secret in Vercel production only |
| PAYSTACK_WEBHOOK_SECRET | Optional modern webhook-only signing secret, starts with whsec_ (production only) |
| PAYSTACK_PREVIOUS_WEBHOOK_SECRET | Optional previous webhook-only signing secret during rotation; remove after overlap |
| PAYSTACK_LIVE_WEBHOOK_ENABLED | true only after webhook setup and validation review |
| PAYSTACK_DVA_ENABLED | true to expose Paystack funding instead of Nomba |
| PAYSTACK_IDENTITY_MODE | basic-pilot for one consenting operator to confirm provider requirements; basic-approved only when confirmed eligible without additional customer KYC |
| PAYSTACK_OPERATOR_USER_ID | Approved operator Supabase UUID |
| PAYSTACK_PILOT_TRANSFERS_ENABLED | true only after actual pilot transfer is authorized |
| PAYSTACK_PUBLIC_FUNDING_ENABLED | true only after pilot and launch checks |
| PAYSTACK_CREDIT_POLICY | gross or net; owner must approve |
| PAYSTACK_MAX_DEPOSIT_KOBO | Approved positive per-transfer gross amount limit in kobo |
| PAYSTACK_DAILY_DEPOSIT_KOBO | Approved positive daily gross cap in kobo, at least transfer cap |

Keep switches unset/false initially. Never use live test events or test keys against the production ledger. A bank account is issued once per user after consent; pending/ambiguous assignments are checked without resubmitting. Changed accounts, changed emails or failed assignments need operator review. Over-limit deposits are stored for review and intentionally do not automatically credit the wallet. Never retry a credit manually without checking provider transaction ID and reference.

Provider documentation: https://paystack.com/docs/payments/dedicated-virtual-accounts/ and https://paystack.com/docs/payments/verify-payments/.

### Automatic enrollment
Registration captures optional, explicit versioned wallet consent and the user's selected bank (Wema or Titan). Users who do not opt in can still use the app and may consent later from Fund Wallet. After email confirmation and a successful login the Home dashboard requests assignment automatically only if the authenticated server confirms eligibility and consent. The user sees the bank and real account number with a copy control when confirmed. Existing users without consent can consent once from Fund Wallet. Pending requests poll read-only, and the unique claim still prevents duplicate assignments. The initial pilot/public switches and provider identity requirements are unchanged.

### Owner's requested public deposit policy (20 December 2026)
Approved target for the eventual public launch: NGN 10,000 per transfer (1,000,000 kobo) and NGN 50,000 per day (5,000,000 kobo), with actual Paystack fees deducted. These values do not change the existing operator-only limits. Do not enable public funding until Paystack confirms the merchant's applicable customer identity verification requirements, the account creation flow supports them, and live purchase fulfillment and reconciliation are verified. Keep webhook signature checks, account ownership checks, transaction PIN, duplicate protection, and ledger integrity protections.
