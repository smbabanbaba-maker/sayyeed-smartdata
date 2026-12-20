// Read-only Faiz data catalogue. Never guess provider endpoints or submit orders.
import {faizSnapshotOffers,FAIZ_CATALOG_AS_OF} from './faiz-catalog.ts';
type Row = Record<string,unknown>;
type Config = {
 path:string; items:string; id:string; network:string; name:string;
 validity:string; category:string; price:string; networkMap:Record<string,string>;
 markupKobo:number; priceUnit:'naira'|'kobo';
};
export type FaizDataOffer={planId:number;name:string;brand:string;price:number;currency:'NGN'};
const HOST='https://faizsmartdata.com';
const obj=(v:unknown):v is Row=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const field=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+){0,5}$/.test(v)&&!v.split('.').some(k=>['__proto__','prototype','constructor'].includes(k));
const value=(v:unknown,path:string)=>path==='$'?v:path.split('.').reduce<unknown>((r,k)=>obj(r)&&Object.hasOwn(r,k)?r[k]:undefined,v);
const clean=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=150?v.trim():undefined;
const networkNames=new Set(['MTN','AIRTEL','GLO','T2','9MOBILE']);
const number=(v:unknown)=>typeof v==='number'?v:typeof v==='string'&&/^\d+(?:\.\d{1,2})?$/.test(v.trim())?Number(v):NaN;
export function parseFaizDataConfig(raw:string|undefined):Config|null{
 if(!raw||raw.length>20000)return null;
 try{
  const body:unknown=JSON.parse(raw);
  if(!obj(body)||!obj(body.data))return null;
  const c=body.data;
  // Fixed origin; a config cannot redirect credentials outside Faiz.
  if(typeof c.path!=='string'||!/^\/api\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\/?$/.test(c.path))return null;
  if(c.items!=='$'&&!field(c.items))return null;
  if(!['id','network','name','validity','category','price'].every(k=>field(c[k])))return null;
  if(!obj(c.networkMap)||Object.keys(c.networkMap).length===0||Object.keys(c.networkMap).length>30||!Object.entries(c.networkMap).every(([k,v])=>k.length>0&&k.length<=40&&typeof v==='string'&&networkNames.has(v)))return null;
  if(c.priceUnit!=='naira'&&c.priceUnit!=='kobo')return null;
  if(typeof c.markupKobo!=='number'||!Number.isSafeInteger(c.markupKobo)||c.markupKobo<0||c.markupKobo>1000000)return null;
  return c as Config;
 }catch{return null}
}
export function faizDataOffers(body:unknown,c:Config):FaizDataOffer[]{
 // Fail closed for an explicit failed or sandbox response.
 if(obj(body)&&(body.success===false||body.sandbox===true||['fail','failed','error','pending'].includes(String(body.status).toLowerCase())))return [];
 const rows=value(body,c.items);
 if(!Array.isArray(rows))return [];
 const seen=new Map<string,FaizDataOffer>();
 const conflicts=new Set<string>();
 for(const v of rows.slice(0,2000)){
  if(!obj(v)||v.active===false||v.disabled===true||v.is_active===false)continue;
  const rawNetwork=value(v,c.network);
  const netKey=typeof rawNetwork==='number'||typeof rawNetwork==='string'?String(rawNetwork).trim():'';
  const network=Object.hasOwn(c.networkMap,netKey)?c.networkMap[netKey]:undefined;
  const id=number(value(v,c.id)),name=clean(value(v,c.name)),validity=clean(value(v,c.validity)),category=clean(value(v,c.category));
  const rawCost=number(value(v,c.price));
  const exact=c.priceUnit==='naira'?rawCost*100:rawCost, cost=Math.round(exact);
  if(!network||!Number.isSafeInteger(id)||id<=0||!name||!validity||!category||!Number.isFinite(exact)||Math.abs(exact-cost)>1e-6||!Number.isSafeInteger(cost)||cost<=0||cost>100000000)continue;
  const key=network+':'+id;
  // Contradictory duplicate product IDs must never be usable as quotes.
  const offer:FaizDataOffer={planId:id,brand:network,name:[network,category,name,validity].join(' · '),price:(cost+c.markupKobo)/100,currency:'NGN'};
  const previous=seen.get(key);
  if(previous&&(previous.name!==offer.name||previous.price!==offer.price))conflicts.add(key);
  else seen.set(key,offer);
 }
 return [...seen.entries()].filter(([key])=>!conflicts.has(key)).map(([,offer])=>offer).sort((a,b)=>a.brand.localeCompare(b.brand)||a.price-b.price||a.planId-b.planId).slice(0,300);
}
export async function fetchFaizDataOffers(env=process.env,fresh=false):Promise<FaizDataOffer[]>{
 const key=env.VTU_API_KEY?.trim();
 const config=parseFaizDataConfig(env.FAIZ_CATALOG_CONFIG);
 if(env.VERCEL_ENV!=='production'||!key||key.startsWith('sk_test_')||!config)return [];
 const url=new URL(config.path,HOST);
 const result=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000),...(fresh?{cache:'no-store'}:{next:{revalidate:60}})} as RequestInit);
 if(!result.ok)return [];
 const body:unknown=await result.json();
 return faizDataOffers(body,config);
}

// The supplied price table may be browsed while the live endpoint is missing.
// Only a successfully fetched live catalog is ever labeled live.
export async function getFaizDataCatalog(env=process.env) {
 const liveOffers=await fetchFaizDataOffers(env).catch(()=>[]);
 if(liveOffers.length)return {items:liveOffers,live:true,asOf:undefined};
 return {items:faizSnapshotOffers(),live:false,asOf:FAIZ_CATALOG_AS_OF};
}

// The same strictly validated mapping can be used for a documented Tosy GET
// catalogue. It is never guessed from a web page or a payment endpoint.
export async function fetchTosyDataOffers(env=process.env,fresh=false):Promise<FaizDataOffer[]>{
 const key=env.TOSY_API_KEY?.trim(),config=parseFaizDataConfig(env.TOSY_CATALOG_CONFIG);
 if(env.VERCEL_ENV!=='production'||!key||!config)return [];
 const result=await fetch(new URL(config.path,'https://tosyconcept.com'),{method:'GET',headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000),...(fresh?{cache:'no-store'}:{next:{revalidate:60}})} as RequestInit);
 if(!result.ok)return [];
 return faizDataOffers(await result.json(),config);
}
