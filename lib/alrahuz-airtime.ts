import {createHmac} from 'node:crypto';
import {supplierGet} from './alrahuz-catalog';
import {alrahuzCapacity,retailKobo} from './alrahuz-checkout';
import {readPricing,markup,isOpen} from './pricing-policy';
import type {admin} from './nomba';
type Row=Record<string,unknown>;
const row=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.map(row):[];
const num=(v:unknown)=>typeof v==='number'||typeof v==='string'&&/^\d+(\.\d+)?$/.test(v)?Number(v):NaN;
const cents=(v:unknown)=>{const n=num(v)*100;return Number.isFinite(n)&&n>=0&&Math.abs(n-Math.round(n))<1e-6?Math.round(n):-1;};
const safeRef=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const secret=()=>process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
const normal=(v:unknown)=>typeof v==='string'?v.toUpperCase():'';
type Offer={network:string;networkId:number;min:number;max:number;discountBps:number};
export function parseAirtimeBillers(body:unknown):Offer[]{
 return rows(row(body).data).flatMap(b=>{
  const network=normal(b.network),networkId=num(b.network_id),discountBps=cents(b.discount_pct);
  const plans=rows(b.plans).filter(p=>p.name==='VTU');
  if(b.status!=='active'||!['MTN','GLO','AIRTEL','9MOBILE'].includes(network)||!Number.isSafeInteger(networkId)||networkId<=0||discountBps<0||discountBps>=10000||plans.length!==1)return [];
  const min=num(plans[0].min_amount),max=num(plans[0].max_amount);
  if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<1||max<min)return [];
  return [{network,networkId,min,max:Math.min(max,5000),discountBps}];
 });
}
export function airtimeQuote(offers:Offer[],network:unknown,face:unknown,key:string|undefined,bps=500){
 const selected=offers.filter(b=>b.network===normal(network));
 if(!key||selected.length!==1||typeof face!=='number'||!Number.isSafeInteger(face))return undefined;
 const b=selected[0];if(face<b.min||face>b.max)return undefined;
 const cost=Math.ceil(face*100*(10000-b.discountBps)/10000),price=retailKobo(cost,bps)/100;
 if(cost<=0||price>10000)return undefined;
 const sku=createHmac('sha256',key).update(JSON.stringify(['ar-airtime-v1',b.networkId,b.network,face,cost])).digest('hex');
 return {...b,face,cost,price,sku};
}
const offers=async()=>parseAirtimeBillers(await supplierGet('billers/?category=airtime'));
export async function airtimeCatalog(db:ReturnType<typeof admin>,network:unknown,face:unknown){
 const [items,capacity]=await Promise.all([offers(),alrahuzCapacity(db,false)]);
 const p=await readPricing(db);const q=airtimeQuote(items,network,face,secret(),markup(p,'Airtime')??500);
 const enabled=isOpen(p,'Airtime')&&!!q&&q.cost<=capacity&&process.env.ALRAHUZ_AIRTIME_DISABLED!=='true';
 return {available:items.length>0,options:items.map(o=>o.network),items:[],sandbox:false,live:true,purchasable:enabled,quote:q?{sku:q.sku,network:q.network,price:q.price,face:q.face,enabled}:undefined};
}
export async function airtimeReady(db:ReturnType<typeof admin>,x:any){
 if(process.env.ALRAHUZ_AIRTIME_DISABLED==='true')return false;
 const c=await airtimeCatalog(db,x.network,x.faceAmount);
 return !!c.quote?.enabled&&c.quote.sku===x.sku&&c.quote.price===x.amount;
}
export function confirmedAirtimeReceipt(body:unknown,q:{networkId:number;face:number;cost:number},phone:string){
 const r=row(body),before=cents(r.balance_before),after=cents(r.balance_after);
 return safeRef(r.ident)&&normal(r.Status)==='SUCCESSFUL'&&r.mobile_number===phone&&r.airtime_type==='VTU'&&cents(r.amount)===q.face*100&&cents(r.paid_amount)===q.cost&&before>=q.cost&&after>=0&&before-after===q.cost&&(r.network===undefined||num(r.network)===q.networkId);
}
export async function orderAirtime(db:ReturnType<typeof admin>,uid:string,digest:string,x:any){
 if(process.env.ALRAHUZ_AIRTIME_DISABLED==='true'||x.acceptPilot!==true||x.alrahuz!==true||typeof x.phone!=='string'||!/^0[789]\d{9}$/.test(x.phone)||typeof x.ref!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.ref)||typeof x.ported!=='boolean')return 'invalid';
 const p=await readPricing(db);if(!isOpen(p,'Airtime'))return 'disabled';const q=airtimeQuote(await offers(),x.network,x.faceAmount,secret(),markup(p,'Airtime')??500);
 if(!q||q.sku!==x.sku||q.price!==x.amount)return 'price';
 const capacity=await alrahuzCapacity(db,false);if(q.cost>capacity)return 'disabled';
 const hold=await db.rpc('sayyeed_alrahuz_reserve',{u:uid,r:x.ref,d:digest,s:'Airtime',p:x.phone,n:q.network,b:q.networkId,k:Math.round(q.price*100),c:q.cost,live_balance:capacity});
 if(hold.error)return 'unavailable';if(hold.data!=='reserved')return hold.data==='conflict'?'duplicate':hold.data;
 let ref:string|null=null,confirmed=false;
 try{
  const response=await fetch('https://www.alrahuzdata.com.ng/api/topup/',{method:'POST',headers:{Authorization:'Token '+process.env.ALRAHUZ_API_KEY,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({network:q.networkId,mobile_number:x.phone,amount:String(q.face),airtime_type:'VTU',Ported_number:x.ported}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  const body=await response.json();if(safeRef(body?.ident))ref=body.ident;
  confirmed=response.ok&&confirmedAirtimeReceipt(body,q,x.phone);
 }catch{/* Ambiguous outcome remains pending; do not repeat or refund automatically. */}
 const result=await db.rpc('sayyeed_alrahuz_record',{r:x.ref,t:ref,confirmed});
 return !result.error&&result.data==='success'?'success':'pending';
}
