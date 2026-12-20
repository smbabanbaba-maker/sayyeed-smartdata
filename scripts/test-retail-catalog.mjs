import assert from 'node:assert/strict';
import {mergeDataCatalog,retailCableCatalog} from '../lib/retail-catalog.ts';
import {faizSnapshotOffers} from '../lib/faiz-catalog.ts';
import {tosyDataPlans} from '../lib/tosy-catalog.ts';
const rows=mergeDataCatalog(faizSnapshotOffers());
assert(rows.length>tosyDataPlans.length);
assert(rows.length>59);
assert.equal(new Set(rows.map(r=>r.planId)).size,rows.length);
for(const r of rows){
 assert(!/\b(faiz|tosy|bilal)\b/i.test(r.name+' '+r.brand));assert(r.price>0);assert.equal(r.currency,'NGN');
 assert.deepEqual(Object.keys(r).sort(),['brand','currency','name','planId','price']);
}
assert(rows.some(r=>r.brand==='MTN'&&r.price===165));
assert(rows.some(r=>r.brand==='MTN'&&r.price===213));
for(const [id,cost] of [[208,133],[209,276],[210,552],[216,11040],[336,710],[337,1050],[219,1110],[188,100000],[189,100000]]){
 const p=tosyDataPlans.find(p=>p.id===id);assert.equal(p.cost,cost);assert.equal(p.price,cost+80);
}
assert(rows.some(r=>r.brand==='9MOBILE'));
assert(retailCableCatalog().length>10);
assert(mergeDataCatalog([]).length>0);
const first=mergeDataCatalog(faizSnapshotOffers(),'1');
const second=mergeDataCatalog(faizSnapshotOffers(),'2');
assert(first.length>0&&second.length>0);
assert(first.some(r=>r.price===213)&&!first.some(r=>r.price===165&&r.brand==='MTN'));
assert(second.some(r=>r.price===165)&&!second.some(r=>r.price===213&&r.brand==='MTN'));
assert.deepEqual(first,mergeDataCatalog([],'1'));
assert.equal(mergeDataCatalog([],'2').length,0);
assert(first.some(r=>r.name.includes('Validity unconfirmed')));
for(const r of [...first,...second])assert(!/\b(faiz|tosy|bilal)\b/i.test(r.name+' '+r.brand));

console.log('Branded retail catalog: both data selections, safe public identifiers, retail prices, network brands, and fallback passed.');
