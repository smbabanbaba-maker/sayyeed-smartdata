import assert from 'node:assert/strict';
import { normalizeGongozState, parseGongozDataTransaction, gongozNetworks } from '../lib/gongoz.ts';

assert.deepEqual(gongozNetworks, { MTN: 1, GLO: 2, '9MOBILE': 3, AIRTEL: 4, SMILE: 6 });
assert.equal(normalizeGongozState('successful'), 'success');
assert.equal(normalizeGongozState('Transaction Failed'), 'failed');
assert.equal(normalizeGongozState('Pending'), 'pending');
assert.equal(normalizeGongozState('unfamiliar'), 'unknown');

const tx = parseGongozDataTransaction({
  id: 37212255, ident: 'Data69ed626ad-91d', Status: 'Successful',
  network: 2, plan: 317, mobile_number: '08155210548', plan_amount: '357',
  api_response: 'Dear Customer, You have successfully gifted 1GB data.'
});
assert.equal(tx?.id, 37212255);
assert.equal(tx?.status, 'success');
assert.equal(tx?.network, 2);
assert.equal(tx?.plan, 317);
assert.equal(tx?.mobileNumber, '08155210548');
assert.equal(tx?.planAmountKobo, 35700);
assert.equal(parseGongozDataTransaction({ id: 'bad' }), null);
assert.equal(parseGongozDataTransaction(null), null);
console.log('GONGOZ adapter tests passed');
