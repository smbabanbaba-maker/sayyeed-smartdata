// This module is for server routes only.
import { accountDetails, isBank, type Bank } from './paystack';
import { admin } from './nomba';

export async function paystack(path: string, body?: object) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key?.startsWith('sk_live_')) throw Error('Live Paystack unavailable');
  const response = await fetch('https://api.paystack.co' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000), redirect: 'error', cache: 'no-store'
  });
  const result = await response.json();
  return { ok: response.ok && result.status === true, http: response.status, data: result.data };
}
export async function availableBanks(): Promise<Bank[]> {
  const result = await paystack('/dedicated_account/available_providers');
  if (!result.ok || !Array.isArray(result.data)) throw Error('Provider list unavailable');
  return [...new Set<Bank>(result.data.map((bank: any)=>bank?.provider_slug).filter(isBank))];
}
export type Claim = {
  user_id: string; email: string; bank_slug: Bank;
  customer_code: string | null; dedicated_id: string | null;
  account_number: string | null; account_name: string | null; bank_name: string | null;
  state: 'pending' | 'ready' | 'review';
};
export const accountTable = 'sayyeed_paystack_accounts';
export const claimColumns = 'user_id,email,bank_slug,customer_code,dedicated_id,account_number,account_name,bank_name,state';

// Fetch from Paystack rather than trusting account details in a browser or webhook.
export async function reconcile(db: ReturnType<typeof admin>, claim: Claim) {
  const result = await paystack('/customer/' + encodeURIComponent(claim.customer_code || claim.email));
  if (result.http === 404) return null;
  if (!result.ok) throw Error('Customer lookup unavailable');
  const found = accountDetails(result.data, claim.email, claim.bank_slug);
  if (!found) {
    if (result.data?.dedicated_account) throw Error('Existing account requires operator review');
    return null;
  }
  if (claim.customer_code && claim.customer_code !== found.customer_code) throw Error('Customer mismatch');
  if (claim.account_number && (claim.account_number !== found.account_number ||
      claim.dedicated_id !== found.dedicated_id)) throw Error('Account mismatch');
  const saved = await db.from(accountTable).update({ ...found, state: 'ready' })
    .eq('user_id', claim.user_id).eq('email', claim.email).eq('bank_slug', claim.bank_slug)
    .or('customer_code.is.null,customer_code.eq.' + found.customer_code)
    .or('account_number.is.null,account_number.eq.' + found.account_number)
    .select(claimColumns).single();
  if (saved.error) throw Error('Account storage failed');
  return saved.data as Claim;
}
