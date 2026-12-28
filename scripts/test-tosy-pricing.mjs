import assert from 'node:assert/strict';
import fs from 'node:fs';
import {priceKobo,dataMarkup} from '../lib/pricing-policy.ts';
import {tosyDataPlans,verifiedTosy} from '../lib/tosy-catalog.ts';

// TOSY catalogue costs are naira amounts. Retail markup is applied in naira;
// the resulting number is passed to the customer UI without a /100 conversion.
assert.equal(priceKobo(138,0),138);
assert.equal(priceKobo(138,1100),154);
assert.equal(priceKobo(280,0),280);
assert.equal(priceKobo(280,1100),311);
assert.equal(priceKobo(138,dataMarkup({overrides:{},global_bps:0})),138);

const plans=tosyDataPlans.filter(p=>verifiedTosy.has(p.id));
for(const network of ['MTN','AIRTEL','GLO','T2']){
  assert.ok(plans.some(p=>p.network===network),`Expected verified TOSY plans for ${network}`);
}
for(const plan of plans){
  assert.ok(plan.size && plan.validity, `Plan ${plan.id} must include size and validity`);
  assert.ok(Number.isSafeInteger(plan.cost) && plan.cost>0, `Plan ${plan.id} must have a positive naira cost`);
}
const source=fs.readFileSync('lib/data-store.ts','utf8');
assert.ok(source.includes('price:priceKobo(p.cost,bps??1100)'));
assert.ok(!source.includes('price:priceKobo(p.cost,bps??1100)/100'));
assert.ok(source.includes('price:priceKobo(p.cost,1100)'));
assert.ok(!source.includes('price:priceKobo(p.cost,1100)/100'));
console.log(`TOSY pricing passed: ${plans.length} verified reference plans across MTN, Airtel, Glo and 9mobile; ₦138 remains ₦138 before markup.`);
