import { admin } from '../../../../lib/nomba';
import { depositPolicy, isCustomer, isReference, liveConfigured, verifiedDeposit, verifyWebhook } from '../../../../lib/paystack';
import { accountTable, claimColumns, paystack, reconcile, type Claim } from '../../../../lib/paystack-provider';

export const runtime = 'nodejs';
export const maxDuration = 45;
const reply = (status: number) => Response.json({ received: status === 200 }, { status });
export async function POST(req: Request) {
  if (!liveConfigured()) return reply(503);
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length > 256000 || !verifyWebhook(raw, req.headers)) return reply(401);
  let event: any;
  try { event = JSON.parse(raw.toString('utf8')); } catch { return reply(400); }
  if (!event?.data) return reply(400);
  const t = event.data;
  try {
    const db = admin();
    if (event.event === 'dedicatedaccount.assign.failed' || event.event === 'customeridentification.failed') {
      const code = t.customer?.customer_code || t.customer_code;
      const email = t.customer?.email || t.email;
      if (!isCustomer(code) && typeof email !== 'string') return reply(503);
      let verifiedEmail = typeof email === 'string' ? email.toLowerCase() : null;
      if (isCustomer(code)) {
        const customer = await paystack('/customer/' + encodeURIComponent(code));
        if (!customer.ok || typeof customer.data?.email !== 'string') return reply(503);
        verifiedEmail = customer.data.email.toLowerCase();
      }
      if (!verifiedEmail) return reply(503);
      const changed = await db.from(accountTable).update({state:'review'}).eq('email',verifiedEmail).eq('state','pending');
      return reply(changed.error ? 503 : 200);
    }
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
    const policy = depositPolicy(claim.user_id);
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
