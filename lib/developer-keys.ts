import { randomBytes, createHash } from 'node:crypto';
export function issueApiKey() {
  const secret='sy_live_'+randomBytes(32).toString('hex');
  return {secret,prefix:secret.slice(0,16),hash:hashApiKey(secret)};
}
export function hashApiKey(secret:string) {
  return createHash('sha256').update(secret,'utf8').digest('hex');
}
// Persist only hash and prefix in a server-only store linked to an authenticated
// reseller. Show the secret once. Never issue keys before account authorization.
