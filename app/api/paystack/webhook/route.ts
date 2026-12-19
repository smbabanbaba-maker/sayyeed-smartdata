import { admin } from '../../../../lib/nomba';
import { creditPolicy, isCustomer, isReference, liveConfigured, verifiedDeposit, verifySignature } from '../../../../lib/paystack';
import { accountTable, claimColumns, paystack, reconcile, type Claim } from '../../../../lib/paystack-provider';

export const runtime = 'nodejs';
export const maxDuration = 45;
const reply = (status: number) => Response.json({ received: status === 200 }, { status });
export async function POST(req: Request) {
  if (!liveConfigured()) return reply(503);
  const raw = await req.text();
  if (raw.length > 256000 || !verifySignature(raw, req.headers.get('x-paystack-signature'), process.env.PAYSTACK_SECRET_KEY!)) return reply(401);
  let event: any;
  try { event = JSON.parse(raw); } catch { return reply(400); }
  if (!event?.data) return reply(400);
  const t = event.data;
  try {
    const db = admin();
    // Assignment is asynchronous. Re-fetch the authoritative customer account before saving.
    if (event.event === 'dedicatedaccount.assign.success') {
      const code = t.customer?.customer_code || t.customer_code;
      const email = t.customer?.email || t.email;
      if (!isCustomer(code) && typeof email !== 'string') return reply(503);
      const query = db.from(accountTable).select(claimColumns);
      const saved = isCustomer(code) ? await query.eq('customer_code', code).maybeSingle() :
        await query.eq('email', email.toLowerCase()).maybeSingle();
      if (saved.error) return reply(503);
      // The customer code may not have been saved yet. Resolve email from Paystack.
      let claim = saved.data as Claim | null;
      if (!claim && isCustomer(code)) {
        const customer = await paystack('/customer/' + encodeURIComponent(code));
        if (!customer.ok || typeof customer.data?.email !== 'string') return reply(503);
        const found = await db.from(accountTable).select(claimColumns).eq('email', customer.data.email.toLowerCase()).maybeSingle();
        if (found.error) return reply(503);
        claim = found.data as Claim | null;
      }
      return reply(!claim || await reconcile(db, claim) ? 200 : 503);
    }
    if (event.event !== 'charge.success' || t.authorization?.channel !== 'dedicated_nuban') return reply(200);
    if (!isReference(t.reference)) return reply(400);
    const check = await paystack('/transaction/verify/' + encodeURIComponent(t.reference));
    const payment = check.ok ? verifiedDeposit(t, check.data) : null;
    if (!payment) return reply(503);
    let saved = await db.from(accountTable).select(claimColumns).eq('customer_code', payment.customer).maybeSingle();
    if (saved.error) return reply(503);
    let claim = saved.data as Claim | null;
    if (!claim || claim.state !== 'ready') {
      const customer = await paystack('/customer/' + encodeURIComponent(payment.customer));
      if (!customer.ok || typeof customer.data?.email !== 'string') return reply(503);
      saved = await db.from(accountTable).select(claimColumns).eq('email', customer.data.email.toLowerCase()).maybeSingle();
      if (saved.error) return reply(503);
      if (!saved.data) return reply(503); // Unmapped transfer requires reconciliation.
      claim = await reconcile(db, saved.data as Claim);
    }
    if (!claim || claim.customer_code !== payment.customer || claim.account_number !== payment.account) return reply(503);
    const policy = creditPolicy();
    if (!policy) return reply(503);
    const result = await db.rpc('sayyeed_credit_paystack', {
      customer: payment.customer, acct: payment.account, tx: payment.id, ref: payment.reference,
      gross: payment.gross, fee: payment.fee, credit: policy.policy === 'gross' ? payment.gross : payment.gross - payment.fee,
      max_credit: policy.max, daily_limit: policy.daily
    });
    // Review is a safely stored payment that needs operator follow-up, never automatic credit.
    return reply(!result.error && ['credited', 'review'].includes(result.data) ? 200 : 503);
  } catch { return reply(503); }
}
