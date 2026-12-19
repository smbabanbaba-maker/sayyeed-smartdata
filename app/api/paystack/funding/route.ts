import { admin } from '../../../../lib/nomba';
import { creditPolicy, fundingEnabled, isBank, profileDetails } from '../../../../lib/paystack';
import { accountTable, availableBanks, claimColumns, paystack, reconcile, type Claim } from '../../../../lib/paystack-provider';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 45;
const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const GET = (req: Request) => funding(req, false);
export const POST = (req: Request) => funding(req, true);

async function funding(req: Request, create: boolean) {
  if (process.env.PAYSTACK_DVA_ENABLED !== 'true') return reply({ state: 'disabled' });
  const token = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token || token.length > 8192) return reply({ state: 'signin' }, 401);
  try {
    const db = admin();
    const { data: { user }, error } = await db.auth.getUser(token);
    if (error || !user?.email || !user.email_confirmed_at) return reply({ state: 'signin' }, 401);
    if (!fundingEnabled(user.id)) {
      return process.env.PAYSTACK_PUBLIC_FUNDING_ENABLED !== 'true' &&
        process.env.PAYSTACK_OPERATOR_USER_ID !== user.id ? reply({ state: 'disabled' }) : reply({ state: 'unavailable' }, 403);
    }
    const email = user.email.toLowerCase();
    const saved = await db.from(accountTable).select(claimColumns).eq('user_id', user.id).maybeSingle();
    if (saved.error) throw Error('Storage unavailable');
    let claim = saved.data as Claim | null;
    if (claim && claim.email !== email) return reply({ state: 'review' }, 409);
    if (!claim && !create) {
      const banks = await availableBanks();
      return banks.length ? reply({ state: 'missing', banks }) : reply({ state: 'unavailable' }, 503);
    }
    if (!claim) {
      const input = await req.json().catch(() => null);
      if (!input || input.consent !== true || !isBank(input.bank)) return reply({ state: 'invalid' }, 400);
      if (!(await availableBanks()).includes(input.bank)) return reply({ state: 'bank-unavailable' }, 409);
      const details = profileDetails(user.user_metadata.full_name, user.user_metadata.phone);
      if (!details) return reply({ state: 'profile' }, 400);
      // Obtain and save an immutable claim before any external assignment request.
      const inserted = await db.from(accountTable).insert({
        user_id: user.id, email, bank_slug: input.bank, consent_at: new Date().toISOString()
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
    const policy = creditPolicy()!;
    return reply({ state: 'ready', ...(publicFunding || pilotFunding ? { name: claim.account_name, number: claim.account_number } : {}),
      bank: claim.bank_name, canTransfer: publicFunding || pilotFunding, pilot: !publicFunding, creditPolicy: policy.policy,
      maxKobo: policy.max, dailyKobo: policy.daily });
  } catch { return reply({ state: 'unavailable' }, 503); }
}
