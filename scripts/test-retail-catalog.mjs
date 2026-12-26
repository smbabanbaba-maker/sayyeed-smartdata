import assert from 'node:assert/strict';
import {mergeDataCatalog,retailCableCatalog} from '../lib/retail-catalog.ts';
import {tosyDataPlans} from '../lib/tosy-catalog.ts';
const rows=mergeDataCatalog([]);
assert.equal(rows.length,tosyDataPlans.length);
assert.equal(new Set(rows.map(r=>r.planId)).size,rows.length);
for(const r of rows){assert(r.price>0);assert.equal(r.currency,'NGN');assert(!/alrahuz|faiz|bilal|nomba/i.test(r.name+' '+r.brand));}
assert(rows.some(r=>r.brand==='MTN'));
assert(rows.some(r=>r.brand==='AIRTEL'));
assert(rows.some(r=>r.brand==='GLO'));
assert(rows.some(r=>r.brand==='9MOBILE'));
assert(retailCableCatalog().length>10);
// Legacy extra catalog input is ignored; no other supplier can add products.
assert.deepEqual(mergeDataCatalog([{planId:999,name:'ALRAHUZ TEST',brand:'MTN',price:1}]),rows);
console.log('TOSY-only retail catalogue: network coverage, unique provider IDs, prices and cable plans passed.');
