import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {dataQuotes,dataProductKey,preferTosyDataOffers,dataQuotesForSelection,applyLiveDataPrices,currentDataQuotes} from '../lib/data-store.ts';
import {parseTosyWallet,tosyDataRequest} from '../lib/tosy.ts';
import {combineDataOptions,describeDataPlan} from '../lib/data-display.ts';
import {mergeDataCatalog} from '../lib/retail-catalog.ts';
import {faizSnapshotOffers} from '../lib/faiz-catalog.ts';
const env={VERCEL_ENV:'production',SUPABASE_SECRET_KEY:'local-test',VTU_API_KEY:'merchant-key',TOSY_API_KEY:'tosy-key'};
const now=Date.parse('2026-12-20T13:00:00+01:00');
const quotes=dataQuotes(env,now);
assert(quotes.length>60);
assert(!quotes.some(q=>q.processor==='tosy'&&[188,189].includes(q.planId)));
assert(quotes.some(q=>q.processor==='tosy'&&q.planId===209&&q.cost===276&&q.price===356));
assert.equal(new Set(quotes.map(q=>q.sku)).size,quotes.length);
assert.equal(dataProductKey('MTN','MTN · SME · 1.0 GB · 1 month'),dataProductKey('MTN','MTN SME 1GB MONTHLY · 30 Days'));
assert.equal(dataProductKey('MTN','MTN SME 1GB + 100MB YOUTUBE · 30 Days'),null);
assert.notEqual(dataProductKey('MTN','MTN SME 1GB WEEKLY · 7 Days'),dataProductKey('MTN','MTN SME 1GB MONTHLY · 30 Days'));
const primary={...quotes.find(q=>q.processor==='tosy'),network:'MTN',title:'MTN · SME · 1.0 GB · 1 month'};
const secondary={...quotes.find(q=>q.processor==='faiz'),network:'MTN',title:'MTN SME 1GB MONTHLY · 30 Days'};
const unique={...secondary,title:'MTN SME 1GB WEEKLY · 7 Days'};
assert.deepEqual(preferTosyDataOffers([secondary,unique,primary]),[unique,primary]);
// Explicit sections are independent, even if the two suppliers offer the same product.
assert.deepEqual(dataQuotesForSelection([secondary,unique,primary],'1'),[primary]);
assert.deepEqual(dataQuotesForSelection([secondary,unique,primary],'2'),[secondary,unique]);
const first=dataQuotesForSelection(quotes,'1'),second=dataQuotesForSelection(quotes,'2');
assert(first.length>0&&second.length>0);
assert(first.every(q=>q.processor==='tosy')&&second.every(q=>q.processor==='faiz'));
assert.equal(first.length+second.length,quotes.length);
assert(!first.some(q=>second.some(p=>p.sku===q.sku)));
// Unified customer list includes both providers, deduplicates reference rows
// and only offers checkout for the exact SKU of an enabled quote.
const quoteSample=dataQuotesForSelection(quotes).map(q=>({sku:q.sku,network:q.network,title:q.title,price:q.price,enabled:q.planId===208&&q.processor==='tosy'}));
const options=combineDataOptions(quoteSample,mergeDataCatalog(faizSnapshotOffers()));
assert(options.some(p=>p.price===213&&p.enabled&&p.sku===first.find(q=>q.planId===208).sku));
assert(options.some(p=>p.price===165&&!p.enabled&&p.sku===second.find(q=>q.planId===213).sku));
assert(options.some(p=>p.network==='AIRTEL'&&!p.sku&&!p.enabled));
assert(options.every(p=>!p.enabled||(p.sku&&quoteSample.some(q=>q.sku===p.sku&&q.price===p.price&&q.enabled))));
assert(options.every(p=>!p.title.match(/tosy|faiz|bilal/i)));
assert.equal(options.filter(p=>p.network==='MTN'&&p.price===213&&p.title.includes('500.0 MB')).length,1);
assert.equal(options.find(p=>p.enabled).price,213);
// All valid options, including unavailable reference cards, are ordered by price.
assert(options.every((p,i)=>i===0||options[i-1].price<=p.price));
assert(options.filter(p=>p.network==='MTN').length>9);
// The customer cards show the real bundle size, term and benefits.
assert.deepEqual(describeDataPlan('MTN · CORPORATE GIFTING · 500.0 MB · 1 month','MTN'),{size:'500',unit:'MB',validity:'1 month',detail:'CORPORATE GIFTING'});
assert.deepEqual(describeDataPlan('MTN 75MB · 1 Day','MTN'),{size:'75',unit:'MB',validity:'1 Day',detail:''});
const bonus=describeDataPlan('MTN 1GB +1GB YOUTUBE NIGHT · 7 Days','MTN');
assert.equal(bonus.size,'1');assert.equal(bonus.unit,'GB');assert.equal(bonus.detail,'+1GB YOUTUBE NIGHT');assert.equal(bonus.validity,'7 Days');
assert.equal(describeDataPlan('MTN SPECIAL AWOOF · 1 Day','MTN').unit,'');
assert.equal(describeDataPlan('MTN · GIFTING · 500.0 MB · Validity unconfirmed','MTN').validity,'Validity unconfirmed');




assert(quotes.every(q=>q.price===q.cost+80&&!q.title.match(/tosy|faiz/i)));
assert(quotes.some(q=>q.processor==='tosy'&&q.planId===208&&q.price===213));
assert(quotes.some(q=>q.processor==='faiz'&&q.planId===213&&q.price===165));
assert(quotes.some(q=>q.processor==='tosy'&&q.network==='9MOBILE'));
assert(!quotes.some(q=>q.processor==='faiz'&&q.network!=='MTN'));
assert(quotes.some(q=>q.processor==='tosy'&&q.planId===306&&q.cost===75&&q.title.endsWith('1 day')));
assert(!quotes.some(q=>q.processor==='tosy'&&[207,249,290,311,188,189,231,320,330,331].includes(q.planId)));
assert.equal(first.length,86);
assert.equal(dataQuotes(env,Date.parse('2026-12-22T17:00:00+01:00')).length,quotes.length);
assert.equal(parseTosyWallet({data:{wallet_balance:'150.25'}}),15025);
assert.equal(parseTosyWallet({balance:'200',wallet_balance:'100'}),null);
assert.equal(parseTosyWallet({error:'denied',balance:500}),null);
assert.equal(parseTosyWallet({balance:'not a number'}),null);
assert.deepEqual(tosyDataRequest('MTN','08012345678',208,false).body,{network:1,mobile_number:'08012345678',plan:208,Ported_number:false});
// Live prices update only known products, and a changed product ID cannot be
// used to buy a different bundle. Missing or malformed configuration fails closed.
const candidate=quotes.find(q=>q.processor==='tosy'&&q.planId===208);
const liveOffer={planId:208,brand:'MTN',name:'MTN · Corporate Gifting · 500 MB · 30 days',price:230.25,currency:'NGN'};
assert.deepEqual(applyLiveDataPrices([candidate],[liveOffer],8000),[{...candidate,price:230.25,cost:150.25}]);
assert.deepEqual(applyLiveDataPrices([candidate],[{...liveOffer,name:'MTN · Corporate Gifting · 500 MB · 7 days'}],8000),[]);
assert.deepEqual(applyLiveDataPrices([candidate],[{...liveOffer,brand:'GLO'}],8000),[]);
assert.deepEqual(applyLiveDataPrices([candidate],[liveOffer],0),[]);
assert.deepEqual(applyLiveDataPrices([candidate],[{...liveOffer,price:80}],8000),[]);
assert.equal((await currentDataQuotes(env,Date.parse('2026-12-22T17:00:00+01:00'))).length,quotes.length);
assert.equal((await currentDataQuotes({...env,TOSY_CATALOG_CONFIG:'invalid'},now)).some(q=>q.processor==='tosy'),false);
const liveConfig=JSON.stringify({data:{path:'/api/example-readonly/',items:'data',id:'id',network:'network',name:'size',validity:'validity',category:'category',price:'api_price',priceUnit:'naira',networkMap:{'1':'MTN'},markupKobo:8000}});
const originalFetch=globalThis.fetch;
try{
 globalThis.fetch=async(url,options)=>{
  assert.equal(String(url),'https://tosyconcept.com/api/example-readonly/');
  assert.equal(options.method,'GET');assert.equal(options.cache,'no-store');
  return Response.json({data:[{id:208,network:1,size:'500MB',category:'Corporate Gifting',validity:'30 days',api_price:'150.25'}]});
 };
 const updated=await currentDataQuotes({...env,TOSY_CATALOG_CONFIG:liveConfig},Date.parse('2026-12-22T18:00:00+01:00'),true);
 assert.equal(updated.length,1);assert.equal(updated[0].price,230.25);
 globalThis.fetch=async()=>new Response('',{status:503});
 assert.deepEqual(await currentDataQuotes({...env,TOSY_CATALOG_CONFIG:liveConfig},now),quotes.filter(q=>q.processor==='faiz')); // no stale Tosy fallback
}finally{globalThis.fetch=originalFetch}
const db=new PGlite();
await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as 'select null::uuid';");
for(const name of ['20261211_wallet','20261212_nomba','20261213_checkout','20261220112659_sayyeed_faiz_operator_pilots','20261220113529_sayyeed_faiz_merchant_pilots','20261220120015_customer_data_launch'])await db.exec(fs.readFileSync('supabase/migrations/'+name+'.sql','utf8'));
const migration=fs.readdirSync('supabase/migrations').find(n=>n.endsWith('_data_store_checkout.sql'))||'data_store_checkout.sql';
await db.exec(fs.readFileSync('supabase/migrations/'+migration,'utf8'));
const u='11111111-1111-1111-1111-111111111111',v='22222222-2222-2222-2222-222222222222',a=crypto.randomUUID(),b=crypto.randomUUID(),c=crypto.randomUUID();
const val=async(sql,params=[])=> (await db.query('select '+sql+' as v',params)).rows[0].v;
const reserve=(uid,ref,processor='faiz',cost=8500,retail=16500,plan=213,live=10317,pin='v2:secret')=>val('sayyeed_data_reserve($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[uid,ref,pin,'08012345678','MTN',plan,retail,processor,cost,live]);
await db.exec("insert into auth.users values ('"+u+"'), ('"+v+"');insert into sayyeed_wallet_entries(user_id,reference,description,amount_kobo) values ('"+u+"','fund-test','Fund',100000),('"+v+"','fund-v','Fund',5000);set role service_role");
assert.equal(await val('sayyeed_first_data_available()'),false);
assert.equal(await reserve(u,a),'setup');
await db.exec("insert into sayyeed_pins(uid,digest) values ('"+u+"','v2:secret'),('"+v+"','v2:secret')");
assert.equal(await reserve(u,a,'faiz',8500,100),'invalid');
assert.equal(await reserve(v,b),'insufficient');
assert.equal(await reserve(u,a),'reserved');
assert.equal(await reserve(u,a),'pending');
assert.equal(await reserve(u,b),'disabled');
assert.equal(await reserve(u,b,'tosy',13300,21300,208,10000),'disabled');
assert.equal(await reserve(u,b,'tosy',13300,21300,208,20000),'duplicate'); // same recipient pending
assert.equal(await val("sayyeed_data_record($1,'data_test','reported_success')",[a]),true);
assert.equal(await val("sayyeed_data_review($1,'success')",[a]),'waiting');
await db.exec("reset role;update sayyeed_data_orders set created_at=now()-interval '3 minutes';set role service_role");
assert.equal(await val("sayyeed_data_review($1,'success')",[a]),'success');
assert.equal(await val("sayyeed_data_review($1,'refunded')",[a]),'success');
assert.equal(await reserve(u,b,'faiz',8500,16500,213),"disabled"); // supplier budget spent
await db.exec("reset role;update sayyeed_orders set created_at=now()-interval '3 minutes' where ref='"+a+"';set role service_role");
assert.equal(await reserve(u,b,'tosy',13300,21300,208,20000),'reserved');
assert.equal(await reserve(u,b,'tosy',13300,21300,208,0),'pending');
assert.equal(await reserve(u,c,'tosy',13300,21300,208,20000),'disabled');
await db.exec("reset role;update sayyeed_data_orders set created_at=now()-interval '3 minutes';set role service_role");
assert.equal(await val("sayyeed_data_review($1,'refunded')",[b]),'refunded');
assert.equal(await val("sayyeed_data_review($1,'refunded')",[b]),'refunded');
await db.exec("reset role");
assert.equal(await val('(select sum(amount_kobo)::int from sayyeed_wallet_entries where user_id=$1)',[u]),83500);
assert.equal(await val("has_function_privilege('authenticated','sayyeed_data_review(uuid,text)','execute')"),false);
assert.equal(await val("has_function_privilege('anon','sayyeed_data_reserve(uuid,uuid,text,text,text,bigint,bigint,text,bigint,bigint)','execute')"),false);
assert.equal(await val("has_table_privilege('authenticated','sayyeed_data_orders','select')"),false);
await db.close();
console.log('Data store:',quotes.length,'verified candidate quotes; price, balance, PIN, pending, cross-processor repeat protection, private permissions and idempotent settlement passed.');
