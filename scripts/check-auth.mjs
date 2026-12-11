// Run manually in the linked project environment. No emails are sent.
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import assert from 'node:assert/strict';

const url = process.env.SUPABASE_URL;
const config = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, config).auth.admin;
const client = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, config);
const auth = client.auth;
const email = 'sayyeed-check-' + randomUUID() + '@example.com';
const password = randomUUID() + '!Aa';
const origin = 'https://sayyeed-smartdata-theta.vercel.app';
function checked(result) {
  if (result.error) throw new Error(result.error.code || 'Auth request failed');
  return result.data;
}
const signup = checked(await admin.generateLink({ type: 'signup', email, password, options: { redirectTo: origin } }));
assert.equal(signup.user.email, email);
try {
  checked(await auth.verifyOtp({ token_hash: signup.properties.hashed_token, type: 'signup' }));
  checked(await auth.signOut());
  const login = checked(await auth.signInWithPassword({ email, password }));
  assert.equal(login.user.id, signup.user.id);
  const updated = checked(await auth.updateUser({ data: { full_name: 'Test account' } }));
  assert.equal(updated.user.user_metadata.full_name, 'Test account');
  const wallet = checked(await client.rpc('sayyeed_wallet_summary'));
  assert.deepEqual(wallet, { balance_kobo: '0', entries: [] });
  checked(await auth.signOut());
  assert.ok((await client.rpc('sayyeed_wallet_summary')).error);
  console.log('ACCOUNT_CHECK passed: confirmation, sign-in, profile, empty wallet, sign-out and anonymous denial.');

} finally {
  checked(await admin.deleteUser(signup.user.id));
}
