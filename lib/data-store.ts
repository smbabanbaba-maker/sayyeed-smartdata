import {alrahuzDataOffers,orderAlrahuzData} from './alrahuz-data';
import {createHmac} from 'node:crypto';
import {dataProductKey} from './data-product.ts';
export {dataProductKey} from './data-product.ts';
import {tosyDataPlans,verifiedTosy} from './tosy-catalog.ts';
import {tosyDataRequest,submitTosyData,readTosyWallet} from './tosy.ts';
import {readPricing,isOpen,dataPrice} from './pricing-policy';
import type {admin} from './nomba.ts';
import {fetchTosyDataOffers,parseFaizDataConfig,type FaizDataOffer} from './faiz-data.ts';

type Processor='tosy';
type Quote={sku:string;processor:Processor;planId:number;network:string;title:string;cost:number;price:number};
type Availability={tosy:number};
export type DataSelection='1'|'2';
// Neutral customer-facing sections; keep actual provider identity server-side.
export function dataQuotesForSelection(quotes:Quote[],selection?:DataSelection):Quote[]{
 if(selection==='1')return quotes.filter(q=>q.processor==='tosy');
 return quotes.filter(q=>q.processor==='tosy');
}
const label=(s:string)=>s==='T2'?'9MOBILE':s;
const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');

function candidateQuotes(env=process.env):Quote[]{
 const key=env.SUPABASE_SERVICE_ROLE_KEY||env.SUPABASE_SECRET_KEY;
 if(!key||env.VERCEL_ENV!=='production'||env.CUSTOMER_DATA_LAUNCH_DISABLED==='true')return [];
 const id=(processor:Processor,planId:number,network:string)=>createHmac('sha256',key).update('data-store-v2:'+processor+':'+planId+':'+network).digest('hex').slice(0,32);
 const q:Quote[]=[];
 if(env.TOSY_API_KEY&&env.TOSY_DATA_DISABLED!=='true')for(const p of tosyDataPlans.filter(p=>verifiedTosy.has(p.id)&&p.cost<=10000)){
  const network=label(p.network);
  q.push({sku:id('tosy',p.id,network),processor:'tosy',planId:p.id,network,title:[network,p.category,p.size,p.validity].join(' · '),cost:p.cost,price:p.price});
 }
 return q.sort((a,b)=>a.network.localeCompare(b.network)||a.price-b.price||a.title.localeCompare(b.title));
}
export function dataQuotes(env=process.env,_now=Date.now()):Quote[]{
 return candidateQuotes(env);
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
export async function currentDataQuotes(env=process.env,_now=Date.now(),fresh=false):Promise<Quote[]>{
 const candidates=candidateQuotes(env);
 if(!candidates.length)return [];
 const result=await Promise.all((['tosy'] as const).map(async processor=>{
  const pool=candidates.filter(q=>q.processor===processor);
  if(!pool.length)return [];
  const raw=env.TOSY_CATALOG_CONFIG;
  if(!raw)return pool;
  const config=parseFaizDataConfig(raw);
  if(!config||config.markupKobo!==8000)return [];
  const offers=await fetchTosyDataOffers(env,fresh).catch(()=>[]);
  return applyLiveDataPrices(pool,offers,config.markupKobo);
 }));
 return result.flat().sort((a,b)=>a.network.localeCompare(b.network)||a.price-b.price||a.title.localeCompare(b.title));
}
export async function dataAvailability(db:ReturnType<typeof admin>,fresh=true):Promise<Availability>{
 const [limits,tosy]=await Promise.all([
  db.from('sayyeed_data_limits').select('processor,remaining_kobo').eq('processor','tosy'),
  readTosyWallet(fresh),
 ]);
 if(limits.error)return {tosy:0};
 const capacity=Number(limits.data[0]?.remaining_kobo||0),balance=tosy??0;
 // Admin-only checkout: an older unresolved order must not disable all new
 // operator tests. Each order still has its own unique reference and is reviewed
 // before customer sales are enabled.
 return {tosy:Math.min(balance,capacity||1000000)};
}
export async function publicDataOffers(db:ReturnType<typeof admin>,selection?:DataSelection){
 const policy=await readPricing(db);const quotes=dataQuotesForSelection(await currentDataQuotes(),selection).map(q=>({...q,price:dataPrice(Math.round(q.cost*100),q.price,policy,'tosy')}));
 // Temporary provider trial: expose Alrahuz data plans only. Do not call
 // the paused TOSY wallet here: a TOSY wallet/configuration error must not
 // make Alrahuz offers and checkout readiness fail.
 return await alrahuzDataOffers(db).catch(()=>[]);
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
 // TOSY is intentionally paused while the Alrahuz provider is being tested.
 return 'disabled';
 const policy=await readPricing(db);if(!isOpen(policy,'Data')||!isOpen(policy,'Data · Tosy'))return 'disabled';const q=(await currentDataQuotes(process.env,Date.now(),true)).map(q=>({...q,price:dataPrice(Math.round(q.cost*100),q.price,policy,'tosy')})).find(p=>p.sku===x.sku);
 if(!q||q.network!==x.network||q.price!==x.amount)return 'price';
 if(q.price>10000)return 'disabled';const capacity=await dataAvailability(db);
 if(capacity.tosy<Math.round(q.cost*100))return 'disabled';
 // The database checks the same live balance and locks the processor against any unresolved order.
 const hold=await db.rpc('sayyeed_data_reserve',{u:uid,r:x.ref,d:digest,p:x.phone,n:q.network,b:q.planId,k:Math.round(q.price*100),v:'tosy',c:Math.round(q.cost*100),live_balance:capacity.tosy});
 if(hold.error)return 'unavailable';
 if(hold.data!=='reserved')return hold.data;
 let reference:string|null=null,state:'reported_success'|'review'='review';
 let diagnostic:{http:number;reportedState:string;errorCode:string|null;providerErrorDetail:string|null}={http:0,reportedState:'unknown',errorCode:'network_or_timeout',providerErrorDetail:null};
 try{
  const result=await submitTosyData(q.network==='9MOBILE'?'T2':q.network,x.phone,q.planId,x.ported);
  if(result.providerId)reference=String(result.providerId);
  diagnostic={http:result.http,reportedState:result.reportedState,errorCode:result.errorCode??null,providerErrorDetail:result.providerErrorDetail??null};
  // Provider acknowledgment is not proof of delivery; keep order unresolved for reconciliation.
  if(result.http>=200&&result.http<300&&['success','successful'].includes(result.reportedState)&&reference)state='reported_success';
 }catch{/* Unknown outcome: keep pending, never automatically repeat or refund. */}
 await db.rpc('sayyeed_data_record',{r:x.ref,t:reference,s:state});
 // Safe, minimal diagnostics only. Never persist request bodies, tokens, or raw provider responses.
 await db.from('sayyeed_data_orders').update({
  provider_http_status:diagnostic.http||null,
  provider_response_state:diagnostic.reportedState,
  provider_error_code:diagnostic.errorCode,
  provider_error_detail:diagnostic.providerErrorDetail
 }).eq('order_ref',x.ref);
 return diagnostic.http>=400?'review':'pending';
}
