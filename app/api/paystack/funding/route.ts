import { admin } from '../../../../lib/nomba';
import { depositPolicy, fundingEnabled, isBank, profileDetails } from '../../../../lib/paystack';
import { hasEnrollmentConsent } from '../../../../lib/paystack-enrollment';
import { accountTable, availableBanks, claimColumns, paystack, reconcile, type Claim } from '../../../../lib/paystack-provider';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;
const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const GET = (req: Request) => funding(req, false);
export const POST = (req: Request) => funding(req, true);

async function funding(req: Request, create: boolean) {
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token || token.length > 8192) return reply({ state: 'signin' }, 401);
  try {
    const db = admin();
    const { data: { user }, error } = await db.auth.getUser(token);
    if (error || !user?.email || !user.email_confirmed_at) return reply({ state: 'signin' }, 401);
    const email = user.email.toLowerCase();
    const saved = await db.from(accountTable).select(claimColumns).eq('user_id', user.id).maybeSingle();
    if (saved.error) throw Error('Storage unavailable');
    let claim = saved.data as Claim | null;
    // Existing verified users must continue seeing their already-issued Wema
    // account even while new DVA enrollment/deposits are paused.
    if (!create && claim?.state === 'ready' && claim.email === email &&
        typeof claim.account_number === 'string' && /^\\d{10}$/.test(claim.account_number)) {
      return reply({ state: 'ready', name: claim.account_name, number: claim.account_number,
        bank: claim.bank_name, canTransfer: false, pilot: true });
    }
    if (process.env.PAYSTACK_DVA_ENABLED !== 'true') return reply({ state: 'disabled' });
    if (!fundingEnabled(user.id)) {
      return process.env.PAYSTACK_PUBLIC_FUNDING_ENABLED !== 'true' &&
        process.env.PAYSTACK_OPERATOR_USER_ID !== user.id ? reply({ state: 'disabled' }) : reply({ state: 'unavailable' }, 403);
    }
    if (claim && claim.email !== email) return reply({ state: 'review' }, 409);
    if (!claim) {
      const details = profileDetails(user.user_metadata.full_name, user.user_metadata.phone);
      if (!details) return reply({ state: 'profile' }, 400);
      const enrolled = hasEnrollmentConsent(user.user_metadata);
      if (!create) {
        const available = await availableBanks();
        const selectedBank = 'wema-bank';
        return available.includes(selectedBank) ? reply({ state: 'missing', autoRequested: enrolled }) : reply({ state: 'unavailable' }, 503);
      }
      const input = await req.json().catch(() => null);
      if (!input || (input.automatic === true ? !enrolled : input.consent !== true)) return reply({ state: 'invalid' }, 400);
      const available = await availableBanks();
      // Old clients may still submit an explicit bank; new users use the default.
      const selectedBank = available.includes('wema-bank') ? 'wema-bank' : undefined;
      if (!selectedBank) return reply({ state: 'bank-unavailable' }, 409);
      // Obtain and save an immutable claim before any external assignment request.
      const inserted = await db.from(accountTable).insert({
        user_id: user.id, email, bank_slug: selectedBank, consent_at: new Date().toISOString()
      }).select(claimColumns).single();
      if (inserted.error) return reply({ state: 'pending' }, 409);
      claim = inserted.data as Claim;
      // Avoid creating another DVA if the customer already owns one.
      const prior = await reconcile(db, claim);
      if (prior) claim = prior;
      else {
        const assigned = await paystack('/dedicated_account/assign', {
          email, ...details, preferred_bank: claim.bank_slug, country: 'NG'
        });
        // Never automatically resubmit after rejection, timeout, or an ambiguous result.
        if (!assigned.ok) {
          await db.from(accountTable).update({ state: 'review' }).eq('user_id', user.id).eq('state', 'pending');
          return reply({ state: 'review' });
        }
        return reply({ state: 'pending' });
      }
    } else {
      const current = await reconcile(db, claim);
      if (!current) return reply({ state: claim.state === 'review' || claim.state === 'ready' ? 'review' : 'pending' });
      claim = current;
    }
    const publicFunding = process.env.PAYSTACK_PUBLIC_FUNDING_ENABLED === 'true' &&
      process.env.PAYSTACK_IDENTITY_MODE === 'basic-approved';
    const pilotFunding = process.env.PAYSTACK_PILOT_TRANSFERS_ENABLED === 'true';
    const policy = depositPolicy(user.id)!;
    return reply({ state: 'ready', name: claim.account_name, number: claim.account_number,
      bank: claim.bank_name, canTransfer: publicFunding || pilotFunding, pilot: !publicFunding, creditPolicy: policy.policy,
      maxKobo: policy.max, dailyKobo: policy.daily });
  } catch { return reply({ state: 'unavailable' }, 503); }
}
