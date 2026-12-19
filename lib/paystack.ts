import { createHmac, timingSafeEqual } from 'node:crypto';

export const banks = ['wema-bank', 'titan-paystack'] as const;
export type Bank = typeof banks[number];
export const isBank = (value: unknown): value is Bank =>
  typeof value === 'string' && (banks as readonly string[]).includes(value);

// Bank allocation is deterministic; only use a provider returned as available.
export function defaultBank(available: readonly string[]): Bank | undefined {
  return banks.find(bank => available.includes(bank));
}

// Never point a preview deployment or a test key at the live wallet ledger.
export function liveConfigured(env = process.env) {
  return env.VERCEL_ENV === 'production' && env.PAYSTACK_LIVE_WEBHOOK_ENABLED === 'true' &&
    !!env.PAYSTACK_SECRET_KEY?.startsWith('sk_live_');
}
export function fundingEnabled(userId: string, env = process.env) {
  if (!liveConfigured(env) || env.PAYSTACK_DVA_ENABLED !== 'true' || !creditPolicy(env)) return false;
  const operator = !!env.PAYSTACK_OPERATOR_USER_ID && env.PAYSTACK_OPERATOR_USER_ID === userId;
  const identityMode = env.PAYSTACK_IDENTITY_MODE;
  // A single consenting operator can test assignment to establish the
  // merchant-specific contract, but cannot bypass provider-required KYC.
  // Public users remain blocked until eligibility is separately confirmed.
  if (identityMode === 'basic-pilot') return operator;
  return identityMode === 'basic-approved' && (env.PAYSTACK_PUBLIC_FUNDING_ENABLED === 'true' || operator);
}
export function creditPolicy(env = process.env) {
  const policy = env.PAYSTACK_CREDIT_POLICY;
  const max = Number(env.PAYSTACK_MAX_DEPOSIT_KOBO);
  const daily = Number(env.PAYSTACK_DAILY_DEPOSIT_KOBO);
  if ((policy !== 'gross' && policy !== 'net') || !Number.isSafeInteger(max) || max <= 0 ||
      !Number.isSafeInteger(daily) || daily < max) return null;
  return { policy, max, daily };
}

// Account level is server-controlled. Never accept tier or KYC claims from
// editable user_metadata, localStorage, a deposit event, or a checkout body.
// Every verified registration starts at Tier 1; higher tiers require a real
// provider-backed identity workflow before they may be assigned.
export const accountTier = 1 as const;
export const publicTierOneLimits = Object.freeze({ max: 1_000_000, daily: 5_000_000 });
export const plannedHigherTierLimits = Object.freeze({
  tier2: Object.freeze({ max: 5_000_000, daily: 20_000_000 }),
  tier3: Object.freeze({ max: 20_000_000, daily: 100_000_000 })
});
export function depositPolicy(userId: string, env = process.env) {
  const pilot = creditPolicy(env);
  if (!pilot) return null;
  const operator = !!env.PAYSTACK_OPERATOR_USER_ID && env.PAYSTACK_OPERATOR_USER_ID === userId;
  // Keep the existing pilot exposure limits until public readiness is
  // confirmed. Public customers receive only the server-owned Tier 1 caps.
  // Once a public DVA is issued, continue to apply its tier cap to actual
  // incoming transfers even if new account enrollment is later paused.
  if (!operator && env.PAYSTACK_IDENTITY_MODE === 'basic-approved')
    return { policy: pilot.policy, ...publicTierOneLimits };
  return pilot;
}


export function verifySignature(raw: string | Buffer, signature: string | null, secret: string) {
  if (!secret || !signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  const expected = createHmac('sha512', secret).update(raw).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

// Paystack's current signing-secret header supports timestamped delivery and
// two signatures during a rotation. A configured signing secret never falls
// back to the deprecated API-key signature on a malformed request.
export function verifyWebhook(raw: Buffer, headers: Headers, env = process.env, now = Math.floor(Date.now()/1000)) {
  if ([env.PAYSTACK_WEBHOOK_SECRET,env.PAYSTACK_PREVIOUS_WEBHOOK_SECRET].some(secret=>secret && !secret.startsWith('whsec_'))) return false;
  const secrets = [env.PAYSTACK_WEBHOOK_SECRET, env.PAYSTACK_PREVIOUS_WEBHOOK_SECRET].filter(
    (secret): secret is string => typeof secret === 'string' && secret.startsWith('whsec_')
  );
  if (!secrets.length) return verifySignature(raw, headers.get('x-paystack-signature'), env.PAYSTACK_SECRET_KEY || '');
  const header = headers.get('paystack-signature');
  if (!header || header.length > 4096) return false;
  let stamp: number | undefined;
  const signatures: string[] = [];
  for (const part of header.split(',')) {
    const equals = part.indexOf('=');
    if (equals < 0) continue;
    const key = part.slice(0,equals).trim(), value = part.slice(equals+1).trim();
    if (key === 't') {
      if (stamp !== undefined || !/^\d{1,12}$/.test(value)) return false;
      stamp = Number(value);
    } else if (key === 'v1') {
      const match = /^whk_[A-Za-z0-9_-]+:([a-f0-9]{128})$/.exec(value);
      if (match) signatures.push(match[1]);
    }
  }
  if (stamp === undefined || !Number.isSafeInteger(stamp) || Math.abs(now-stamp)>300 || !signatures.length) return false;
  for (const secret of secrets) {
    const hash = createHmac('sha512',secret).update(String(stamp)+'.').update(raw).digest();
    if (signatures.some(hex=>timingSafeEqual(hash,Buffer.from(hex,'hex')))) return true;
  }
  return false;
}
export const isReference = (v: unknown): v is string =>
  typeof v === 'string' && /^[A-Za-z0-9_.=-]{1,150}$/.test(v);
export const isCustomer = (v: unknown): v is string =>
  typeof v === 'string' && /^CUS_[A-Za-z0-9]{1,80}$/.test(v);
export const isAccount = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{10}$/.test(v);

// Only a confirmed dedicated-account transfer can affect the wallet.
// Both the signed event and independent verify response must agree.
export function verifiedDeposit(event: any, verified: any) {
  const valid = (t: any) => t?.domain === 'live' && t.status === 'success' &&
    t.currency === 'NGN' && t.authorization?.channel === 'dedicated_nuban' &&
    isReference(t.reference) && Number.isSafeInteger(t.id) && t.id > 0 &&
    Number.isSafeInteger(t.amount) && t.amount > 0 &&
    isCustomer(t.customer?.customer_code) && isAccount(t.authorization?.receiver_bank_account_number);
  if (!valid(event) || !valid(verified) ||
      event.id !== verified.id || event.reference !== verified.reference ||
      event.amount !== verified.amount || event.customer.customer_code !== verified.customer.customer_code ||
      event.authorization.receiver_bank_account_number !== verified.authorization.receiver_bank_account_number ||
      !Number.isSafeInteger(verified.fees) || verified.fees < 0 || verified.fees >= verified.amount) return null;
  return { id: String(verified.id), reference: verified.reference as string,
    customer: verified.customer.customer_code as string,
    account: verified.authorization.receiver_bank_account_number as string,
    gross: verified.amount as number, fee: verified.fees as number };
}

export function profileDetails(name: unknown, phone: unknown) {
  if (typeof name !== 'string' || typeof phone !== 'string') return null;
  const words = name.trim().split(/\s+/);
  const number = phone.trim().replace(/[ -]/g,'').replace(/^0/, '+234');
  if (words.length < 2 || words.join(' ').length > 100 || !/^\+234[789]\d{9}$/.test(number) ||
      words.some(w => !/^[\p{L}\p{M}.'’-]+$/u.test(w))) return null;
  return { first_name: words[0], last_name: words.slice(1).join(' '), phone: number };
}

export function accountDetails(customer: any, email: string, bank: Bank) {
  const a = customer?.dedicated_account;
  if (customer?.domain !== 'live' || typeof customer.email !== 'string' ||
      customer.email.toLowerCase() !== email.toLowerCase() || !isCustomer(customer.customer_code) ||
      a?.active !== true || a?.assigned !== true || a.currency !== 'NGN' || a.bank?.slug !== bank ||
      !Number.isSafeInteger(a.id) || a.id <= 0 || !isAccount(a.account_number) ||
      typeof a.account_name !== 'string' || !a.account_name || a.account_name.length > 200 ||
      typeof a.bank.name !== 'string' || !a.bank.name || a.bank.name.length > 100) return null;
  return { customer_code: customer.customer_code as string, dedicated_id: String(a.id),
    account_number: a.account_number as string, account_name: a.account_name as string,
    bank_name: a.bank.name as string };
}
