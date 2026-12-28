import assert from 'node:assert/strict';
import fs from 'node:fs';
import {priceKobo} from '../lib/pricing-policy.ts';
import {tosyDataPlans,verifiedTosy} from '../lib/tosy-catalog.ts';

assert.equal(priceKobo(138,0),138);
assert.equal(priceKobo(138,1100),154);
assert.equal(priceKobo(280,0),280);
assert.equal(priceKobo(280,1100),311);

const plans=tosyDataPlans.filter(p=>verifiedTosy.has(p.id));
for(const network of ['MTN','AIRTEL','GLO','T2']) {
 assert.ok(plans.some(p=>p.network===network), `Missing verified plans for ${network}`);
}
for(const plan of plans) {
 assert.ok(Number.isSafeInteger(plan.cost)&&plan.cost>0);
 assert.ok(plan.size&&plan.validity);
}
const source=fs.readFileSync('lib/data-store.ts','utf8');
assert.ok(source.includes('price:priceKobo(p.cost,1100)'));
assert.ok(source.includes('price:priceKobo(p.cost,bps??1100)'));
assert.ok(!source.includes('price:priceKobo(p.cost,1100)/100'));
assert.ok(!source.includes('price:priceKobo(p.cost,bps??1100)/100'));
console.log(`TOSY Naira price regression passed for ${plans.length} reference plans.`);
