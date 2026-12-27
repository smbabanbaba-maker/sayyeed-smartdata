import {createHmac} from 'node:crypto';
import {loadAlrahuzCatalog,supplierGet,type SupplierItem} from './alrahuz-catalog';
import {readPricing,markup,isOpen,pricingTitle,priceKobo} from './pricing-policy';
import type {admin} from './nomba';
export const directServices=['voice','router','smile','alpha','kirani'];
export const directService=(s:string)=>directServices.includes(s);
const secret=()=>process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
const providerPin=()=>process.env.ALRAHUZ_TRANSACTION_PIN;
const configured=(requirePin=true)=>!!(secret()&&process.env.ALRAHUZ_API_TOKEN&&(!requirePin||/^\d{5}$/.test(providerPin()||''))&&process.env.VERCEL_ENV==='production'&&process.env.ALRAHUZ_CHECKOUT_DISABLED!=='true');
const kobo=(x:unknown)=>{if(typeof x!=='number'&&!(typeof x==='string'&&/^\d+(\.\d{1,2})?$/.test(x)))return -1;const n=Number(x)*100;return Number.isFinite(n)&&n>=0&&Math.abs(n-Math.round(n))<1e-5?Math.round(n):-1;};
export const retailKobo=(cost:number,bps=500)=>priceKobo(cost,bps);
const directQuote=(service:string,p:SupplierItem,bps=500)=>{
 const cost=kobo(p.price),key=secret();
 if(!directService(service)||!p.vendor||!p.vendor.name||!key||cost<=0||retailKobo(cost,bps)>1000000)return;
 const sku=createHmac('sha256',key).update(JSON.stringify(['alrahuz-v1',service,p.vendor.id,p.vendor.path,p.vendor.name,p.name,p.brand,cost])).digest('hex');
 return {sku,cost,price:retailKobo(cost,bps)/100,vendor:p.vendor,brand:p.brand||''};
};
export async function alrahuzCapacity(db:ReturnType<typeof admin>,requirePin=true){
 if(!configured(requirePin))return 0;
 try{const w=await supplierGet('wallet-balance/');
 const balance=kobo(w.balance);
 // An older unresolved order must not disable every Alrahuz plan. Each purchase
 // is reserved against the live supplier balance using its own unique order ref.
 if(w.currency!=='NGN'||balance<0||(w.wallet_balance!==undefined&&kobo(w.wallet_balance)!==balance))return 0;
 return balance;
 }catch{return 0;}
}
export function publicAlrahuzItem(service:string,p:SupplierItem,capacity:number,bps=500,open=true){
 const {vendor,...item}=p;
 const cost=kobo(p.price),q=directQuote(service,p,bps);
 return {...item,price:p.currency==='PCT'?p.price:cost>0?retailKobo(cost,bps)/100:p.price,sku:q?.sku,enabled:open&&!!q&&q.cost<=capacity};
}
export async function alrahuzReady(db:ReturnType<typeof admin>,service:string,selection?:{sku?:unknown;network?:unknown;amount?:unknown}){
 if(!directService(service)||!configured())return false;
 const policy=await readPricing(db),title=pricingTitle[service],bps=markup(policy,title)??500;if(!isOpen(policy,title))return false;
 const capacity=await alrahuzCapacity(db);if(capacity<=0)return false;
 const c=await loadAlrahuzCatalog(service,new URLSearchParams());
 return c.items.some(p=>{const q=directQuote(service,p,bps);return q&&q.cost<=capacity&&(typeof selection?.sku!=='string'||(q.sku===selection.sku&&q.brand===selection.network&&q.price===selection.amount));});
}
export async function orderAlrahuz(db:ReturnType<typeof admin>,uid:string,digest:string,service:string,x:any){
 if(!configured()||!directService(service))return 'disabled';
 if(x.alrahuz!==true||x.acceptPilot!==true||typeof x.sku!=='string'||typeof x.phone!=='string'||!/^\d{6,16}$/.test(x.phone)||(!['router','smile'].includes(service)&&!/^0[789]\d{9}$/.test(x.phone))||typeof x.ref!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.ref))return 'invalid';
 const c=await loadAlrahuzCatalog(service,new URLSearchParams());
 const policy=await readPricing(db),title=pricingTitle[service],bps=markup(policy,title)??500;if(!isOpen(policy,title))return 'disabled';
 const q=c.items.map(p=>directQuote(service,p,bps)).find(p=>p?.sku===x.sku);
 if(!q||q.price!==x.amount||q.brand!==x.network)return 'price';
 const capacity=await alrahuzCapacity(db);
 if(capacity<q.cost)return 'disabled';
 const hold=await db.rpc('sayyeed_alrahuz_reserve',{u:uid,r:x.ref,d:digest,s:x.service,p:x.phone,n:q.brand,b:q.vendor.id,k:Math.round(q.price*100),c:q.cost,live_balance:capacity});
 if(hold.error)return 'unavailable';
 if(hold.data!=='reserved')return hold.data==='conflict'?'duplicate':hold.data;
 let ref:string|null=null,confirmed=false;
 try{
  const response=await fetch('https://www.alrahuzdata.com.ng/api/v1/'+q.vendor.path,{method:'POST',headers:{Authorization:'Token '+process.env.ALRAHUZ_API_TOKEN,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({product_id:q.vendor.id,phone:x.phone,pin:providerPin()}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  const body=await response.json(),receipt=body?.data;
  if(typeof receipt?.ident==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(receipt.ident))ref=receipt.ident;
  confirmed=response.ok&&body.status===true&&receipt?.status==='SUCCESS'&&!!ref&&kobo(receipt.amount)===q.cost&&receipt.phone===x.phone&&receipt.plan===q.vendor.name;
 }catch{/* Unknown outcome stays pending; never retry or refund automatically. */}
 const result=await db.rpc('sayyeed_alrahuz_record',{r:x.ref,t:ref,confirmed});
 return !result.error&&result.data==='success'?'success':'pending';
}
