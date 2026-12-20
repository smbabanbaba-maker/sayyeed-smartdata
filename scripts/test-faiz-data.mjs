import assert from 'node:assert/strict';
import {parseFaizDataConfig,faizDataOffers,fetchFaizDataOffers,getFaizDataCatalog} from '../lib/faiz-data.ts';
// Synthetic response contract, never an assumed or actual Faiz endpoint.
const mapping={data:{path:'/api/example-readonly',items:'data',id:'id',network:'network',name:'size',validity:'validity',category:'category',price:'api_price',priceUnit:'naira',networkMap:{'1':'MTN','2':'AIRTEL'},markupKobo:8000}};
const config=parseFaizDataConfig(JSON.stringify(mapping));
assert.ok(config);
const plan={id:12,network:1,size:'500MB',validity:'30 days',category:'Corporate Gifting',api_price:'138'};
const offers=faizDataOffers({data:[plan,{...plan},{...plan,id:13,network:2,api_price:'100.50'},{...plan,id:14,api_price:undefined},{...plan,id:15,active:false},{...plan,id:16,network:9},{...plan,id:17,validity:''}]},config);
assert.equal(offers.length,2);
assert.deepEqual(faizDataOffers({data:[plan,{...plan,api_price:'170'}]},config),[]);
assert.deepEqual(offers.find(v=>v.brand==='MTN'),{planId:12,brand:'MTN',name:'MTN · Corporate Gifting · 500MB · 30 days',price:218,currency:'NGN'});
assert.equal(offers.find(v=>v.brand==='AIRTEL').price,180.5);
assert.deepEqual(faizDataOffers({sandbox:true,data:[plan]},config),[]);
assert.deepEqual(faizDataOffers({status:'failed',data:[plan]},config),[]);
assert.deepEqual(faizDataOffers({data:[{...plan,api_price:'-3'}]},config),[]);
assert.equal(parseFaizDataConfig(JSON.stringify({data:{...mapping.data,path:'https://evil.example/api/foo'}})),null);
assert.equal(parseFaizDataConfig(JSON.stringify({data:{...mapping.data,path:'/api/../secret'}})),null);
assert.equal(parseFaizDataConfig(JSON.stringify({data:{...mapping.data,price:'__proto__'}})),null);
assert.equal(parseFaizDataConfig(JSON.stringify({data:{...mapping.data,markupKobo:-1}})),null);
assert.deepEqual(await fetchFaizDataOffers({VERCEL_ENV:'production'}),[]);
assert.deepEqual(await fetchFaizDataOffers({VERCEL_ENV:'preview',VTU_API_KEY:'synthetic',FAIZ_CATALOG_CONFIG:JSON.stringify(mapping)}),[]);
console.log('Faiz data: mapping validation, exact retail price, unavailable plan filtering, sandbox rejection and configuration gates passed.');

// The real price list supplied by the operator is dated and read-only.
const snapshot=await getFaizDataCatalog({VERCEL_ENV:'production'});
assert.equal(snapshot.live,false);
assert.equal(snapshot.asOf,'2026-12-20');
assert.equal(snapshot.items.length,59);
assert.equal(new Set(snapshot.items.map(p=>p.planId)).size,59);
for(const [brand,count] of [['MTN',39],['GLO',3],['9MOBILE',2],['AIRTEL',15]])assert.equal(snapshot.items.filter(p=>p.brand===brand).length,count);
for(const [id,brand,retail] of [[148,'MTN',630],[151,'MTN',828],[208,'MTN',780],[210,'GLO',380],[182,'9MOBILE',340],[171,'AIRTEL',140],[187,'AIRTEL',60080],[219,'AIRTEL',490]]) {
 const p=snapshot.items.find(p=>p.planId===id);
 assert.equal(p.brand,brand);
 assert.equal(p.price,retail);
 assert.equal(p.currency,'NGN');
 assert.ok(!('cost' in p)&&!('networkId' in p));
}
assert.match(snapshot.items.find(p=>p.planId===210).name,/3 Days$/);
assert.equal(snapshot.items.filter(p=>p.name==='AIRTEL 75MB DAILY · 1 Day').length,2);
assert.ok(snapshot.items.every(p=>p.price>0));
console.log('Faiz price list: 59 unique plan IDs across four networks, exact sampled prices plus existing N80 markup, read-only fallback, no guessed network IDs.');
