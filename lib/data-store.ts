import {alrahuzDataOffers,orderAlrahuzData} from './alrahuz-data';
import {createHmac} from 'node:crypto';
import {dataProductKey} from './data-product.ts';
export {dataProductKey} from './data-product.ts';
import {faizSnapshotPlans} from './faiz-catalog.ts';
import {tosyDataPlans,verifiedTosy} from './tosy-catalog.ts';
import {faizDataRequest,faizRequestInit,faizPurchaseReceipt} from './faiz-purchase.ts';
import {tosyDataRequest,submitTosyData,readTosyWallet} from './tosy.ts';
import {readPricing,isOpen,dataPrice} from './pricing-policy';
import type {admin} from './nomba.ts';
import {fetchFaizDataOffers,fetchTosyDataOffers,parseFaizDataConfig,type FaizDataOffer} from './faiz-data.ts';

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
const expiry=Date.parse('2026-12-22T17:00:00+01:00');

const safeRef=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const label=(s:string)=>s==='T2'?'9MOBILE':s;

export function preferTosyDataOffers(quotes:Quote[]):Quote[]{
 const primary=new Set(quotes.filter(q=>q.processor==='tosy').map(q=>dataProductKey(q.network,q.title)).filter(Boolean));
 return quotes.filter(q=>q.processor==='tosy'||!primary.has(dataProductKey(q.network,q.title)));
}

function candidateQuotes(env=process.env):Quote[]{
 const key=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SECRET_KEY;
 if(!key||env.VERCEL_ENV!=='production'||env.CUSTOMER_DATA_LAUNCH_DISABLED==='true')return [];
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
export function dataQuotes(env=process.env,now=Date.now()):Quote[]{
 return now<expiry?candidateQuotes(env):[];
}
// A live price can change only a previously verified carrier/product ID.
// Match the actual bundle, category and validity; a recycled ID is not enough.
export function applyLiveDataPrices(candidates:Quote[],offers:FaizDataOffer[],markupKobo:number):Quote[]{
 if(markupKobo!==8000)return [];
 return candidates.flatMap(q=>{
  const matches=offers.filter(p=>p.planId===q.planId&&label(p.brand)===q.network);
  if(matches.length!==1)return [];
  const offer=matches[0],key=dataProductKey(q.network,q.title);
  const same=normalize(q.title)===normalize(offer.name)||(key!==null&&key===dataProductKey(q.network,offer.name));
  const kobo=Math.round(offer.price*100),cost=kobo-markupKobo;
  if(!same||Math.abs(offer.price*100-kobo)>1e-6||cost<=0||cost>1000000)return [];
  return [{...q,cost:cost/100,price:kobo/100}];
 });
}
export async function currentDataQuotes(env=process.env,now=Date.now(),fresh=false):Promise<Quote[]>{
 const candidates=candidateQuotes(env);
 if(!candidates.length)return [];
 const result=await Promise.all((['faiz','tosy'] as const).map(async processor=>{
  const pool=candidates.filter(q=>q.processor===processor);
  if(!pool.length)return [];
  const raw=processor==='faiz'?env.FAIZ_CATALOG_CONFIG:env.TOSY_CATALOG_CONFIG;
  if(!raw)return now<expiry?pool:[];
  const config=parseFaizDataConfig(raw);
  if(!config||config.markupKobo!==8000)return [];
  const offers=await (processor==='faiz'?fetchFaizDataOffers(env,fresh):fetchTosyDataOffers(env,fresh)).catch(()=>[]);
  return applyLiveDataPrices(pool,offers,config.markupKobo);
 }));
 return result.flat().sort((a,b)=>a.network.localeCompare(b.network)||a.price-b.price||a.title.localeCompare(b.title));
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
 const policy=await readPricing(db);const quotes=dataQuotesForSelection(await currentDataQuotes(),selection).map(q=>({...q,price:dataPrice(Math.round(q.cost*100),q.price,policy)}));
 const [capacity,extra]=await Promise.all([dataAvailability(db),selection===undefined||selection==='2'?alrahuzDataOffers(db).catch(()=>[]):Promise.resolve([])]);
 return [...quotes.map(q=>({sku:q.sku,network:q.network,title:q.title,price:q.price,enabled:isOpen(policy,'Data')&&q.price<=10000&&Math.round(q.cost*100)<=capacity[q.processor]})),...extra];
}
export async function dataStoreAvailable(db:ReturnType<typeof admin>,selection?:{sku?:unknown;network?:unknown;amount?:unknown}){
 const offers=await publicDataOffers(db);
 if(typeof selection?.sku!=='string')return offers.some(q=>q.enabled);
 const exact=(q:{sku:string;network:string;price:number;enabled:boolean})=>q.sku===selection.sku&&q.network===selection.network&&q.price===selection.amount&&q.enabled;
 if(offers.some(exact))return true;
 return selection.sku.startsWith('ar-')&&(await alrahuzDataOffers(db,true)).some(exact);
}
export async function orderData(db:ReturnType<typeof admin>,uid:string,digest:string,x:any){
 if(x?.service!=='Data'||x.customerData!==true||x.acceptPilot!==true||typeof x.sku!=='string'||typeof x.phone!=='string'||!/^0[789]\d{9}$/.test(x.phone)||typeof x.ref!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.ref)||typeof x.ported!=='boolean')return 'invalid';
 if(x.sku.startsWith('ar-'))return await orderAlrahuzData(db,uid,digest,x);
 const policy=await readPricing(db);if(!isOpen(policy,'Data'))return 'disabled';const q=(await currentDataQuotes(process.env,Date.now(),true)).map(q=>({...q,price:dataPrice(Math.round(q.cost*100),q.price,policy)})).find(p=>p.sku===x.sku);
 if(!q||q.network!==x.network||q.price!==x.amount)return 'price';
 if(q.price>10000)return 'disabled';const capacity=await dataAvailability(db);
 if(capacity[q.processor]<Math.round(q.cost*100))return 'disabled';
 // The database checks the same live balance and locks the processor against any unresolved order.
 const hold=await db.rpc('sayyeed_data_reserve',{u:uid,r:x.ref,d:digest,p:x.phone,n:q.network,b:q.planId,k:Math.round(q.price*100),v:q.processor,c:Math.round(q.cost*100),live_balance:capacity[q.processor]});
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
