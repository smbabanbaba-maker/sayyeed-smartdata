import {createHmac} from 'node:crypto';
import {faizSnapshotPlans} from './faiz-catalog.ts';
import {tosyDataPlans,verifiedTosy} from './tosy-catalog.ts';
import {faizDataRequest,faizRequestInit,faizPurchaseReceipt} from './faiz-purchase.ts';
import {tosyDataRequest,submitTosyData,readTosyWallet} from './tosy.ts';
import type {admin} from './nomba.ts';

type Processor='faiz'|'tosy';
type Quote={sku:string;processor:Processor;planId:number;network:string;title:string;cost:number;price:number};
type Availability={faiz:number;tosy:number};
export type DataSelection='1'|'2';
// Neutral customer-facing sections; keep actual provider identity server-side.
export function dataQuotesForSelection(quotes:Quote[],selection?:DataSelection):Quote[]{
 if(selection==='1')return quotes.filter(q=>q.processor==='tosy');
 if(selection==='2')return quotes.filter(q=>q.processor==='faiz');
 return preferTosyDataOffers(quotes);
}
const expiry=Date.parse('2026-12-22T00:00:00+01:00');

const safeRef=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const label=(s:string)=>s==='T2'?'9MOBILE':s;
// Match only explicit category, size and validity. A bonus/night/social bundle
// is not interchangeable with a standard bundle of the same advertised size.
export function dataProductKey(network:string,title:string):string|null{
 const name=title.toUpperCase().replace(/·/g,' ').replace(/\s+/g,' ').trim();
 const match=name.match(/^(?:MTN|AIRTEL|GLO|9MOBILE|T2) (SME|CG|CORPORATE GIFTING|GIFTING) (\d+(?:\.\d+)?)\s*(MB|GB)(?: (MONTHLY|WEEKLY|DAILY))? (\d+)\s*(DAY|DAYS|MONTH|MONTHS|HOUR|HOURS)$/);
 if(!match)return null;
 const [,category,size,unit,period,duration,span]=match;
 const n=Number(duration);
 const days=span.startsWith('MONTH')?30*n:span.startsWith('HOUR')?n/24:n;
 if(period&&days!==({MONTHLY:30,WEEKLY:7,DAILY:1} as const)[period as 'MONTHLY'|'WEEKLY'|'DAILY'])return null;
 return [network,category==='CG'?'CORPORATE GIFTING':category,Number(size),unit,days].join('|');
}
export function preferTosyDataOffers(quotes:Quote[]):Quote[]{
 const primary=new Set(quotes.filter(q=>q.processor==='tosy').map(q=>dataProductKey(q.network,q.title)).filter(Boolean));
 return quotes.filter(q=>q.processor==='tosy'||!primary.has(dataProductKey(q.network,q.title)));
}

export function dataQuotes(env=process.env,now=Date.now()):Quote[]{
 const key=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SECRET_KEY;
 if(!key||env.VERCEL_ENV!=='production'||env.CUSTOMER_DATA_LAUNCH_DISABLED==='true'||now>=expiry)return [];
 const id=(processor:Processor,planId:number,network:string)=>createHmac('sha256',key).update('data-store-v2:'+processor+':'+planId+':'+network).digest('hex').slice(0,32);
 const q:Quote[]=[];
 if(env.VTU_API_KEY&&!env.VTU_API_KEY.startsWith('sk_test_')&&env.FAIZ_DATA_PILOT_DISABLED!=='true'){
  for(const p of faizSnapshotPlans.filter(p=>p.brand==='MTN'&&p.cost<=10000)){
   const name=p.name.toUpperCase().startsWith('MTN ')?p.name:'MTN '+p.name;
   q.push({sku:id('faiz',p.planId,p.brand),processor:'faiz',planId:p.planId,network:p.brand,title:name+' · '+p.validity,cost:p.cost,price:p.cost+80});
  }
 }
 if(env.TOSY_API_KEY&&env.TOSY_DATA_DISABLED!=='true')for(const p of tosyDataPlans.filter(p=>verifiedTosy.has(p.id)&&p.cost<=10000)){
  const network=label(p.network);
  q.push({sku:id('tosy',p.id,network),processor:'tosy',planId:p.id,network,title:[network,p.category,p.size,p.validity].join(' · '),cost:p.cost,price:p.price});
 }
 return q.sort((a,b)=>a.network.localeCompare(b.network)||a.price-b.price||a.title.localeCompare(b.title));
}
export async function dataAvailability(db:ReturnType<typeof admin>):Promise<Availability>{
 const zero={faiz:0,tosy:0};
 const [limits,pending,old,oldMerchant,tosy]=await Promise.all([
  db.from('sayyeed_data_limits').select('processor,remaining_kobo'),
  db.from('sayyeed_data_orders').select('processor').is('checked_at',null),
  db.from('sayyeed_first_data_checkout').select('order_ref').is('checked_at',null),
  db.from('sayyeed_faiz_operator_pilots').select('kind').eq('kind','data').limit(1),
  readTosyWallet(),
 ]);
 if(limits.error||pending.error||old.error||oldMerchant.error)return zero;
 const capacity=(p:Processor)=>Number(limits.data.find(l=>l.processor===p)?.remaining_kobo||0);
 const isPending=(p:Processor)=>pending.data.some(o=>o.processor===p);
 const balance=tosy??0;
 return {faiz:isPending('faiz')||old.data.length||oldMerchant.data.length?0:capacity('faiz'),tosy:isPending('tosy')?0:Math.min(balance,capacity('tosy')||1000000)};
}
export async function publicDataOffers(db:ReturnType<typeof admin>,selection?:DataSelection){
 const quotes=dataQuotesForSelection(dataQuotes(),selection);
 if(!quotes.length)return [];
 const capacity=await dataAvailability(db);
 return quotes.map(q=>({sku:q.sku,network:q.network,title:q.title,price:q.price,enabled:q.cost*100<=capacity[q.processor]}));
}
export async function dataStoreAvailable(db:ReturnType<typeof admin>){
 const quotes=dataQuotes();
 if(!quotes.length)return false;
 const capacity=await dataAvailability(db);
 return quotes.some(q=>q.cost*100<=capacity[q.processor]);
}
export async function orderData(db:ReturnType<typeof admin>,uid:string,digest:string,x:any){
 if(x?.service!=='Data'||x.customerData!==true||x.acceptPilot!==true||typeof x.sku!=='string'||typeof x.phone!=='string'||!/^0[789]\d{9}$/.test(x.phone)||typeof x.ref!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.ref)||typeof x.ported!=='boolean')return 'invalid';
 const q=dataQuotes().find(p=>p.sku===x.sku);
 if(!q||q.network!==x.network||q.price!==x.amount)return 'price';
 const capacity=await dataAvailability(db);
 // The database checks the same live balance and locks the processor against any unresolved order.
 const hold=await db.rpc('sayyeed_data_reserve',{u:uid,r:x.ref,d:digest,p:x.phone,n:q.network,b:q.planId,k:q.price*100,v:q.processor,c:q.cost*100,live_balance:capacity[q.processor]});
 if(hold.error)return 'unavailable';
 if(hold.data!=='reserved')return hold.data;
 let reference:string|null=null,state:'reported_success'|'review'='review';
 try{
  if(q.processor==='tosy'){
   const result=await submitTosyData(q.network==='9MOBILE'?'T2':q.network,x.phone,q.planId,x.ported);
   if(result.providerId)reference=String(result.providerId);
   // Tosy HTTP acknowledgment or status alone is not proof of delivery.
   if(result.http>=200&&result.http<300&&['success','successful'].includes(result.reportedState)&&reference)state='reported_success';
  }else{
   const req=faizDataRequest(1,q.planId,x.phone);
   const r=await fetch('https://faizsmartdata.com'+req.path,faizRequestInit(req,process.env.VTU_API_KEY!));
   const body=await r.json().catch(()=>null),receipt=faizPurchaseReceipt(req,body,r.status);
   if(receipt.reportedState==='success'&&safeRef(receipt.reference)){
    reference=receipt.reference;
    // A mismatched plan stays in review even when the provider reports success.
    if(typeof body?.plan==='string'&&normalize(q.title).includes(normalize(body.plan)))state='reported_success';
   }
  }
 }catch{/* Unknown outcome: keep pending, never automatically repeat or refund. */}
 await db.rpc('sayyeed_data_record',{r:x.ref,t:reference,s:state});
 return 'pending';
}
