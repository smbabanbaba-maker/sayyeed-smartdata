import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.TOSY_API_KEY='mock-read-only-token';
const calls=[];
globalThis.fetch=async (url,init={})=>{
  calls.push({url:String(url),method:init.method||'GET',headers:init.headers||{}});
  return Response.json({status:'success',data:{wallet_balance:'123.45'}});
};
const tosy=await import('../lib/tosy.ts');
assert.deepEqual(await tosy.checkTosyConnection(),{configured:true,authenticated:true,http:200});
assert.equal(await tosy.readTosyWallet(true),12345);
assert.equal(calls.length,2);
for(const call of calls){
  assert.equal(call.method,'GET','read-only account checks must never send a purchase request');
  assert.equal(call.url,'https://tosyconcept.com/api/user/');
  assert.equal(call.headers.Authorization,'Token mock-read-only-token');
}
assert.equal(tosy.parseTosyWallet({data:{wallet_balance:'12.34'},user:{balance:'99.00'}}),null,'conflicting balance fields must fail closed');
assert.equal(tosy.parseTosyWallet({error:'unauthorized',balance:'12.34'}),null,'error payloads must not be treated as balances');
assert.equal(tosy.tosyDataRequest('MTN','08012345678',208,false).path,'/api/data/');
assert.throws(()=>tosy.tosyDataRequest('MTN','bad',208,false));
const checkout=fs.readFileSync('app/api/checkout/route.ts','utf8');
assert.ok(checkout.includes("status:'disabled'") && checkout.includes("provider:'tosy'"));
assert.ok(checkout.includes('No provider request or wallet mutation was made'));
const offers=fs.readFileSync('app/api/customer-data/offers/route.ts','utf8');
assert.ok(offers.includes('purchasable:false') && offers.includes("provider:'tosy'"));
assert.ok(offers.includes('enabled:false'));
const validation=fs.readFileSync('app/api/service-validation/route.ts','utf8');
assert.ok(validation.includes('match(/^Bearer '),'Bearer token parsing must exist');
assert.ok(validation.includes('test(recipient)'),'recipient validation must exist');
assert.ok(validation.includes('https://tosyconcept.com'),'validation must call TOSY');
assert.ok(!validation.toLowerCase().includes('alrahuz'),'service validation must not fall back to ALRAHUZ');
console.log('TOSY read-only mock tests passed: authenticated GET, wallet parsing, malformed/conflicting responses, request builders, disabled checkout, disabled offers, and TOSY-only validation.');
