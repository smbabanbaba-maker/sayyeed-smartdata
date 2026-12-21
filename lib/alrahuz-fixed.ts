import {createHmac} from 'node:crypto';
import {supplierGet,type Row} from './alrahuz-catalog';
import {alrahuzCapacity,retailKobo} from './alrahuz-checkout';
import {readPricing,markup,isOpen} from './pricing-policy';
import type {admin} from './nomba';
const titles:Record<string,string>={cable:'Cable TV',exam:'Exam PIN',recharge:'Recharge PIN',datacard:'Data Card',coupon:'Data Coupon'};
export const fixedService=(s:string|undefined)=>!!s&&Object.hasOwn(titles,s);
const obj=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const rows=(v:unknown)=>Array.isArray(v)?v.map(obj):[];
const str=(v:unknown)=>typeof v==='string'?v.trim():'';
const num=(v:unknown)=>typeof v==='number'||typeof v==='string'&&/^\d+(\.\d+)?$/.test(v)?Number(v):NaN;
const kobo=(v:unknown)=>{const n=num(v)*100;return Number.isFinite(n)&&n>=0&&Math.abs(n-Math.round(n))<1e-6?Math.round(n):-1};
const id=(v:unknown)=>Number.isSafeInteger(num(v))&&num(v)>0?num(v):0;
const key=()=>process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
const enabled=()=>process.env.ALRAHUZ_FIXED_DISABLED!=='true'&&!!key();
type Offer={service:string;brand:string;name:string;cost:number;vendor:number;network:number;sku?:string;price:number};
export async function fixedOffers(service:string,get=supplierGet,secret=key(),bps=500):Promise<Offer[]>{
 const offers:Offer[]=[];
 function add(brand:string,name:string,cost:unknown,vendor:number,network:number,available=true){
  const c=kobo(cost);if(!brand||!name||c<=0||c>1000000000)return;
  const sku=available&&vendor&&network&&secret&&retailKobo(c,bps)<=1000000?createHmac('sha256',secret).update(JSON.stringify(['fixed-v1',service,brand,name,c,vendor,network])).digest('hex'):undefined;
  offers.push({service,brand,name,cost:c,vendor,network,sku,price:retailKobo(c,bps)/100});
 }
 if(service==='cable'||service==='exam'){
  for(const b of rows((await get('billers/?category='+(service==='exam'?'education':'cable'))).data)){
   if(b.status!=='active')continue;
   const rawBrand=str(b.name).toUpperCase(),brand=service==='cable'&&rawBrand==='STARTIME'?'STARTIMES':rawBrand,network=id(service==='exam'?b.exam_id:b.cable_id),plans=rows(b.plans);
   for(const p of plans){
    const supported=service==='cable'?['DSTV','GOTV','STARTIMES'].includes(brand):plans.length===1&&b.requires_profile===false&&['WAEC','NECO','NABTEB','NEBTEB','NBAIS'].includes(brand);
    add(brand,str(p.name??p.package),p.effective_amount??p.amount,id(p.id),network,supported);
   }
  }
 }else if(service==='datacard'){
  for(const p of rows((await get('billers/data-card/plans/')).data))add(str(p.network_name??p.network),[str(p.plan),str(p.plan_type),str(p.month_validate)].filter(Boolean).join(' · '),p.datacard_plan_amount??p.amount,id(p.id),id(p.network_id));
 }else if(service==='coupon'||service==='recharge'){
  const family=service==='coupon'?'data-coupon':'recharge-pin';
  const nets=rows((await get('billers/'+family+'/networks/')).data).filter(n=>/^[a-z0-9-]{1,48}$/.test(str(n.biller_slug??n.slug))).slice(0,12);
  const sets=await Promise.all(nets.map(async n=>({n,d:obj((await get('billers/'+family+'/'+(service==='coupon'?'plans':'denominations')+'/?biller_slug='+encodeURIComponent(str(n.biller_slug??n.slug)))).data)})));
  for(const {n,d} of sets){
   const brand=str(d.network??n.network??n.name);
   if(service==='coupon')for(const p of rows(d.plans))add(str(p.network_name??p.network)||brand,[str(p.plan),str(p.plan_type),str(p.month_validate)].filter(Boolean).join(' · '),p.amount,id(p.id),id(n.network_id));
   else for(const p of rows(d.denominations))if(num(p.denomination)>0&&num(p.amount_to_pay)<=num(p.denomination))add(brand,'₦'+num(p.denomination).toLocaleString('en-NG')+' Recharge PIN',p.amount_to_pay,id(p.recharge_id),id(n.network_id),num(p.available_count)>0);
  }
 }
 return [...new Map(offers.map(q=>[JSON.stringify([q.brand,q.name,q.cost,q.vendor,q.network]),q])).values()].sort((a,b)=>a.price-b.price||a.name.localeCompare(b.name));
}
export async function fixedCatalog(db:ReturnType<typeof admin>,service:string){
 const p=await readPricing(db),title=titles[service];const [os,cap]=await Promise.all([fixedOffers(service,supplierGet,key(),markup(p,title)??500),alrahuzCapacity(db,false)]);
 const items=os.map((q,i)=>({planId:i+1,name:q.name,brand:q.brand,price:q.price,currency:'NGN',sku:q.sku,enabled:isOpen(p,title)&&enabled()&&!!q.sku&&q.cost<=cap}));
 return {items,available:items.length>0,purchasable:items.some(x=>x.enabled),sandbox:false,live:true};
}
const find=async(db:ReturnType<typeof admin>,s:string,x:any)=>{const p=await readPricing(db);if(!isOpen(p,titles[s]))return undefined;return (await fixedOffers(s,supplierGet,key(),markup(p,titles[s])??500)).find(q=>!!q.sku&&q.sku===x.sku&&q.brand===x.network&&q.price===x.amount)};
export async function fixedReady(db:ReturnType<typeof admin>,s:string,x:any){
 if(!enabled())return false;
 const q=await find(db,s,x);return !!q&&q.cost<=await alrahuzCapacity(db,false);
}
const safe=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const validCode=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9*# -]{4,160}$/.test(v)&&/\d/.test(v);
const api='https://www.alrahuzdata.com.ng/api/';
async function request(path:string,body?:object){
 const r=await fetch(api+path,{method:body?'POST':'GET',headers:{Authorization:'Token '+process.env.ALRAHUZ_API_KEY,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('Provider unavailable');return obj(await r.json());
}
function positive(v:unknown){return v===true||['success','successful','verified','valid','true'].includes(str(v).toLowerCase())}
async function cableValid(q:Offer,recipient:string){
 const r=await request('validateiuc/?'+new URLSearchParams({smart_card_number:recipient,cablename:q.brand}));
 const fields=[r,obj(r.data),obj(r.result)];
 return !fields.some(f=>f.error||f.errors||f.status===false||f.valid===false||f.verified===false)&&fields.some(f=>[f.status,f.success,f.valid,f.verified].some(positive))&&fields.some(f=>['customer_name','customerName','Customer_Name','CustomerName','name'].some(n=>str(f[n]).length>1));
}
export function fixedReceipt(r:Row,q:Offer,recipient:string){
 const ref=safe(r.ident)?r.ident:null;
 const before=kobo(r.balance_before),after=kobo(r.balance_after);
 const confirmed=!!ref&&str(r.Status).toUpperCase()==='SUCCESSFUL'&&before>=q.cost&&after>=0&&before-after===q.cost;
 if(!confirmed)return {ref,confirmed:false,codes:[] as {pin:string;serial?:string}[]};
 if(q.service==='cable'){
  const matches=String(r.smart_card_number??r.smartcard_number??'')===recipient&&(id(r.cableplan??r.cable_plan)===q.vendor||str(r.package??r.plan)===q.name);
  return {ref,confirmed:matches,codes:[] as {pin:string;serial?:string}[]};
 }
 const pins=Array.isArray(r.pins)?r.pins:[];
 const raw=pins[0],p=obj(raw),pin=typeof raw==='string'?raw:p.pin??p.PIN,serial=p.serial??p.serial_number;
 const codes=validCode(pin)&&pins.length===1?[{pin,...(validCode(serial)?{serial}:{})}]:[];
 return {ref,confirmed:codes.length===1,codes};
}
export async function orderFixed(db:ReturnType<typeof admin>,uid:string,digest:string,s:string,x:any){
 if(!enabled()||x.acceptPilot!==true||x.alrahuz!==true||typeof x.phone!=='string'||typeof x.ref!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.ref))return 'invalid';
 if(s==='cable'?!/^\d{6,20}$/.test(x.phone):!/^[-A-Za-z0-9 .]{2,48}$/.test(x.phone))return 'invalid';
 const q=await find(db,s,x);if(!q)return 'price';
 const cap=await alrahuzCapacity(db,false);if(cap<q.cost)return 'disabled';
 if(s==='cable'){const limit=await db.rpc('sayyeed_faiz_claim_lookup',{p_user:uid});if(limit.error||limit.data!==true)return 'disabled';try{if(!await cableValid(q,x.phone))return 'invalid'}catch{return 'disabled'}}
 const hold=await db.rpc('sayyeed_alrahuz_reserve',{u:uid,r:x.ref,d:digest,s:titles[s],p:x.phone,n:q.brand,b:q.vendor,k:Math.round(q.price*100),c:q.cost,live_balance:cap});
 if(hold.error)return 'unavailable';if(hold.data!=='reserved')return hold.data==='conflict'?'duplicate':hold.data;
 let ref:string|null=null,confirmed=false,codes:{pin:string;serial?:string}[]=[];
 try{
  const route=s==='cable'?'cablesub/':s==='exam'?'epin/':s==='recharge'?'rechargepin/':s==='coupon'?'datarechargepin/':'data-card/';
  const body=s==='cable'?{cablename:q.network,cableplan:q.vendor,smart_card_number:x.phone}:s==='exam'?{exam_name:q.brand,quantity:1}:s==='recharge'?{network:q.network,network_amount:q.vendor,quantity:1,name_on_card:x.phone}:s==='coupon'?{network:q.network,data_plan:q.vendor,quantity:1,name_on_card:x.phone}:{plan:q.vendor,quantity:1,name_on_card:x.phone};
  const r=await request(route,body);const receipt=fixedReceipt(r,q,x.phone);ref=receipt.ref;confirmed=receipt.confirmed;codes=receipt.codes;
  if(ref&&!confirmed){try{const detail=await request(route+encodeURIComponent(ref)+'/');const checked=fixedReceipt(detail,q,x.phone);if(checked.ref===ref&&checked.confirmed){confirmed=true;codes=checked.codes}}catch{}}
 }catch{/* ambiguous response: keep reservation, never resubmit */}
 const result=s==='cable'?await db.rpc('sayyeed_alrahuz_record',{r:x.ref,t:ref,confirmed}):confirmed?await db.rpc('sayyeed_alrahuz_deliver',{r:x.ref,t:ref,delivery:codes}):await db.rpc('sayyeed_alrahuz_record',{r:x.ref,t:ref,confirmed:false});
 return !result.error&&result.data==='success'?'success':'pending';
}
