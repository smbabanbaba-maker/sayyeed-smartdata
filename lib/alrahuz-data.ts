import {createHmac} from 'node:crypto';
import {supplierGet} from './alrahuz-catalog';
import {alrahuzCapacity,retailKobo} from './alrahuz-checkout';
import {readPricing,dataMarkup,isOpen} from './pricing-policy';
import type {admin} from './nomba';
import {dataProductKey} from './data-product';
type Quote={sku:string;network:string;networkId:number;planId:number;title:string;cost:number;price:number;eligible:boolean};
const row=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const rows=(x:unknown)=>Array.isArray(x)?x.map(row):[];
const str=(x:unknown)=>typeof x==='string'?x.trim():'';
const int=(x:unknown)=>typeof x==='number'||typeof x==='string'&&/^\d+$/.test(x)?Number(x):NaN;
const cents=(x:unknown)=>{if(typeof x!=='number'&&!(typeof x==='string'&&/^\d+(\.\d{1,2})?$/.test(x)))return -1;const v=Number(x)*100;return Number.isFinite(v)&&v>=0&&Math.abs(v-Math.round(v))<1e-5?Math.round(v):-1};
const payload=(x:unknown):Record<string,unknown>=>{
 let current=row(x);
 for(let i=0;i<4;i++){
  const next=[current.data,current.result,current.order,current.transaction].map(row).find(v=>Object.keys(v).length>0);
  if(!next)break;
  current=next;
 }
 return current;
};

function findByCustomerRef(value:unknown,customerRef:string):Record<string,unknown>|null{
 const seen=new Set<object>();
 const visit=(node:unknown,depth:number):Record<string,unknown>|null=>{
  if(depth>12||!node||typeof node!=='object')return null;
  if(seen.has(node as object))return null;
  seen.add(node as object);
  if(Array.isArray(node)){
   for(const item of node){const found=visit(item,depth+1);if(found)return found;}
   return null;
  }
  const current=row(node);
  if(str(current.customer_ref??current.customerRef)===customerRef)return current;
  for(const key of ['data','result','orders','results','items','order','transaction']){
   if(current[key]!==undefined){const found=visit(current[key],depth+1);if(found)return found;}
  }
  return null;
 };
 return visit(value,0);
}
const providerText=(value:string)=>value.replace(/(token|authorization|api[_-]?key|secret)\s*[:=]\s*["']?[^\s,"'}]+/gi,'$1=[REDACTED]').slice(0,8000);
async function logProvider(db:ReturnType<typeof admin>,orderRef:string,endpoint:string,status:number|null,body:string,parsed:Record<string,unknown>,outcome:string){
 try{
  await db.from('sayyeed_alrahuz_api_logs').insert({
   order_ref:orderRef,endpoint,http_status:status,response_body:providerText(body),
   parsed_order_id:Number.isSafeInteger(int(parsed.id??parsed.order_id??parsed.transaction_id))?int(parsed.id??parsed.order_id??parsed.transaction_id):null,
   parsed_ident:str(parsed.ident??parsed.reference)||null,
   parsed_customer_ref:str(parsed.customer_ref??parsed.customerRef)||null,outcome
  });
 }catch{/* Diagnostics must never alter checkout outcome. */}
}
async function findAlrahuzOrderByCustomerRef(token:string,customerRef:string,webhookIdent:string):Promise<Record<string,unknown>|null>{
 for(let page=1;page<=5;page++){
  const response=await fetch('https://www.alrahuzdata.com.ng/api/data/?page='+page,{
   method:'GET',headers:{Authorization:'Token '+token,Accept:'application/json'},
   redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)
  });
  const body=await response.text();
  if(!response.ok)throw new Error('ALRAHUZ order history unavailable: HTTP '+response.status);
  let decoded:unknown;try{decoded=JSON.parse(body);}catch{throw new Error('ALRAHUZ order history returned invalid JSON');}
  const root=row(decoded);
  const results=rows(Array.isArray(root.results)?root.results:row(root.data).results);
  for(const order of results){
   const ref=str(order.customer_ref??order.customerRef);
   const ident=str(order.ident??order.reference);
   if(ref===customerRef||(!!webhookIdent&&ident===webhookIdent))return order;
  }
  if(!root.next)break;
 }
 return null;
}
async function refundVerifiedProviderFailure(
 db:ReturnType<typeof admin>,orderRef:string,httpStatus:number,verified:Record<string,unknown>,
 expected:{networkId:number;planId:number;phone:string;cost:number;vendorOrderId:number}
):Promise<boolean>{
 const status=str(verified.Status??verified.status).toLowerCase();
 const ident=str(verified.ident??verified.reference);
 const customerRef=str(verified.customer_ref??verified.customerRef);
 const amount=cents(verified.plan_amount??verified.amount);
 const exact=status==='failed'
  &&int(verified.id??verified.order_id??verified.transaction_id)===expected.vendorOrderId
  &&/^[A-Za-z0-9_-]{1,128}$/.test(ident)
  &&customerRef===orderRef
  &&int(verified.network)===expected.networkId
  &&int(verified.plan)===expected.planId
  &&str(verified.mobile_number??verified.phone)===expected.phone
  &&amount===expected.cost;
 if(!exact)return false;
 const result=await db.rpc('sayyeed_alrahuz_fail_verified',{
  r:orderRef,http_status:httpStatus,provider_status:status,
  provider_order_id:expected.vendorOrderId,provider_ident:ident,
  customer_ref:customerRef,network_id:expected.networkId,plan_id:expected.planId,
  mobile_number:expected.phone,amount_kobo:expected.cost,
  provider_error:providerText(str(verified.api_response??verified.message??'ALRAHUZ confirmed order status failed.')).slice(0,1000)
 });
 return !result.error&&result.data==='refunded';
}
function validityLabel(v:string,size:string){
 // Normalize only an unqualified duration, never bonus or app-specific terms.
 const cleaned=v.replace(/^=\s*/,'').trim();
 const plain=cleaned.match(/^(\d+)\s*(DAY|DAYS|MONTH|MONTHS)(?:\s+VALIDITY)?$/i);
 if(plain)return plain[1]+' '+plain[2].toLowerCase();
 const suffix=cleaned.match(/^(\d+)\s*(DAY|DAYS)\s*VALIDITY\s*\(([^)]+)\)$/i);
 const prefix=cleaned.match(/^\(([^)]+)\)\s*(\d+)\s*(DAY|DAYS)\s*VALIDITY$/i);
 const normalized=(s:string)=>s.replace(/\s/g,'').toUpperCase().replace(/\.0(?=[MG]B)/,'');
 if(suffix&&normalized(suffix[3])===normalized(size))return suffix[1]+' '+suffix[2].toLowerCase();
 if(prefix&&normalized(prefix[1])===normalized(size))return prefix[2]+' '+prefix[3].toLowerCase();
 return v.replace(/·/g,'-');
}
export async function alrahuzDataQuotes(offlineOnly=false,bps=500):Promise<Quote[]>{
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 const token=process.env.ALRAHUZ_API_TOKEN;
 if(!key||!token||/\\s/.test(token))return [];
 // Classic /api/data/ purchases require the IDs returned by /api/get/network/,
 // not the separate App API biller/product catalog IDs.
 const response=await fetch('https://www.alrahuzdata.com.ng/api/get/network/',{
  method:'GET',
  headers:{Authorization:'Token '+token,Accept:'application/json'},
  redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)
 });
 if(!response.ok)throw new Error('ALRAHUZ classic data catalog unavailable');
 const raw=row(await response.json());
 const catalog=row(raw.data&&typeof raw.data==='object'?raw.data:raw);
 const res:Quote[]=[];
 const networkNames:Record<string,string>={MTN:'MTN',GLO:'GLO',AIRTEL:'AIRTEL','9MOBILE':'9MOBILE',NINE_MOBILE:'9MOBILE'};
 for(const [networkKey,entryValue] of Object.entries(catalog)){
  const entry=row(entryValue),info=row(entry.network_info);
  const network=networkNames[str(info.name??networkKey).toUpperCase()];
  const networkId=int(info.id??entry.network_id??entry.id);
  if(!network||!Number.isSafeInteger(networkId)||networkId<=0)continue;
  for(const p of rows(entry.data_plans??entry.plans)){
   // Only expose plans ALRAHUZ explicitly marks as enabled and online.
   // Missing flags are treated as unavailable rather than risking a bad purchase.
   if(p.disable!==false||p.is_offline_plan!==false)continue;
   if(offlineOnly)continue;
   const planId=int(p.id??p.plan_id);
   const cost=cents(p.plan_amount??p.amount??p.effective_amount);
   const sizeValue=p.plan_size!==undefined&&p.plan_size!==null?String(p.plan_size).trim():str(p.name??p.size);
   const volume=str(p.plan_Volume??p.plan_volume??p.volume);
   const size=sizeValue?(volume&&!/\\b(?:MB|GB)\\b/i.test(sizeValue)?sizeValue+' '+volume:sizeValue):'';
   const category=str(p.plan_type??p.type??p.category??'DATA').toUpperCase();
   const validity=str(p.validity??p.month_validate??p.duration??'');
   if(!size||!Number.isSafeInteger(planId)||planId<=0||cost<=0||cost>1000000000)continue;
   const title=[network,category,size,validityLabel(validity,size)].filter(Boolean).join(' · ');
   const sku='ar-'+createHmac('sha256',key).update(JSON.stringify(['data-alrahuz-classic-v2',networkId,planId,title,cost])).digest('hex');
   const price=retailKobo(cost,bps)/100;
   res.push({sku,network,networkId,planId,title,cost,price,eligible:price<=10000});
  }
 }
 const unique=new Map<string,Quote>();
 for(const p of res){const k=p.network+'|'+p.planId;const prev=unique.get(k);if(!prev||p.price<prev.price)unique.set(k,p);}
 return [...unique.values()].sort((a,b)=>a.price-b.price||a.title.localeCompare(b.title));
}
export async function alrahuzDataOffers(db:ReturnType<typeof admin>,offlineOnly=false){
 const p=await readPricing(db);
 if(!isOpen(p,'Data')||!isOpen(p,'Data · Alrahuz')||process.env.ALRAHUZ_DATA_CHECKOUT_DISABLED==='true')return [];
 const [quotes,capacity]=await Promise.all([alrahuzDataQuotes(offlineOnly,dataMarkup(p,'alrahuz')??500),alrahuzCapacity(db,false)]);
 return quotes.map(q=>({sku:q.sku,network:q.network,title:q.title,price:q.price,enabled:q.eligible&&q.cost<=capacity}));
}
export async function orderAlrahuzData(db:ReturnType<typeof admin>,uid:string,digest:string,x:any){
 if(process.env.ALRAHUZ_DATA_CHECKOUT_DISABLED==='true')return 'disabled';
 const p=await readPricing(db),bps=dataMarkup(p,'alrahuz')??500;if(!isOpen(p,'Data')||!isOpen(p,'Data · Alrahuz'))return 'disabled';const q=(await alrahuzDataQuotes(false,bps)).find(p=>p.sku===x.sku)??(await alrahuzDataQuotes(true,bps)).find(p=>p.sku===x.sku);
 if(!q||q.network!==x.network||q.price!==x.amount)return 'price';
 if(!q.eligible)return 'disabled';
 const capacity=await alrahuzCapacity(db,false);
 if(capacity<q.cost)return 'disabled';
 const hold=await db.rpc('sayyeed_alrahuz_reserve',{u:uid,r:x.ref,d:digest,s:'Data',p:x.phone,n:q.network,b:q.planId,k:Math.round(q.price*100),c:q.cost,live_balance:capacity,network_id:q.networkId});
 if(hold.error)return 'unavailable';
 if(hold.data!=='reserved')return hold.data==='conflict'?'duplicate':hold.data;
 let reference:string|null=null,vendorOrderId:number|null=null,confirmed=false;
 let outcome:'pending_network'|'review_rejected'|'pending_unconfirmed'='pending_network';
 try{
  const endpoint='/api/data/';
  const r=await fetch('https://www.alrahuzdata.com.ng'+endpoint,{method:'POST',headers:{Authorization:'Token '+process.env.ALRAHUZ_API_TOKEN,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({network:q.networkId,plan:q.planId,mobile_number:x.phone,Ported_number:x.ported,customer_ref:x.ref}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  const responseBody=await r.text();
  let decoded:unknown={};try{decoded=JSON.parse(responseBody);}catch{decoded={raw:responseBody};}
  const purchase=payload(decoded);
  const matchedPurchase=findByCustomerRef(decoded,x.ref)??purchase;
  await logProvider(db,x.ref,endpoint,r.status,responseBody,matchedPurchase,'purchase_response');
  const id=int(matchedPurchase.id??matchedPurchase.order_id??matchedPurchase.transaction_id??purchase.id??purchase.order_id??purchase.transaction_id);
  if(Number.isSafeInteger(id)&&id>0)vendorOrderId=id;
  const purchaseIdent=str(matchedPurchase.ident??matchedPurchase.reference??purchase.ident??purchase.reference);
  if(/^[A-Za-z0-9_-]{1,128}$/.test(purchaseIdent))reference=purchaseIdent;
  if(!r.ok){
   const rootReply=row(decoded);
   const rejectionState=str(rootReply.status??rootReply.state??purchase.status??purchase.state).toLowerCase();
   const errorText=(value:unknown):string=>typeof value==='string'?value.trim():Array.isArray(value)?value.map(str).filter(Boolean).join('; '):'';
   const rejectionError=errorText(rootReply.error)||errorText(rootReply.detail)||errorText(purchase.error)||errorText(purchase.detail);
   const explicitReject = r.status===400 && (
    rootReply.status===false || rootReply.success===false ||
    purchase.status===false || purchase.success===false ||
    ['error','failed','failure','rejected'].includes(rejectionState) ||
    !!rejectionError
   );
   const providerReason = providerText(
    str(rootReply.message??rootReply.detail??rootReply.description??
        purchase.message??purchase.detail??purchase.description) || rejectionError ||
    'ALRAHUZ rejected the purchase (HTTP '+r.status+').'
   ).slice(0,1000);
   if(explicitReject){
    const rejected=await db.rpc('sayyeed_alrahuz_fail',{r:x.ref,http_status:r.status,provider_error:providerReason});
    if(!rejected.error && rejected.data==='refunded')return 'refunded';
   }
   outcome='review_rejected';
  }else if(!vendorOrderId){
   // ALRAHUZ documents GET /api/data/ as the paginated order history.
   // Match the exact customer_ref; if the webhook arrived first, use its
   // ident as a second exact key. Never guess from phone/amount alone.
   const hook=await db.from('sayyeed_alrahuz_webhook_events')
    .select('ident').eq('customer_ref',x.ref).maybeSingle();
   if(hook.error)throw new Error('Could not read ALRAHUZ webhook reference');
   const webhookIdent=str(hook.data?.ident);
   const listed=await findAlrahuzOrderByCustomerRef(process.env.ALRAHUZ_API_TOKEN!,x.ref,webhookIdent);
   if(listed){
    const listedId=int(listed.id??listed.order_id??listed.transaction_id);
    if(Number.isSafeInteger(listedId)&&listedId>0)vendorOrderId=listedId;
    const listedIdent=str(listed.ident??listed.reference);
    if(/^[A-Za-z0-9_-]{1,128}$/.test(listedIdent))reference=listedIdent;
   }
   if(!vendorOrderId){
    outcome='pending_unconfirmed';
   }else{
    const verifyPath='/api/data/'+vendorOrderId;
    const check=await fetch('https://www.alrahuzdata.com.ng'+verifyPath,{method:'GET',headers:{Authorization:'Token '+process.env.ALRAHUZ_API_TOKEN,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
    const verifyBody=await check.text();
    let verifyDecoded:unknown={};try{verifyDecoded=JSON.parse(verifyBody);}catch{verifyDecoded={raw:verifyBody};}
    const verified=payload(verifyDecoded);
    await logProvider(db,x.ref,verifyPath,check.status,verifyBody,verified,'customer_ref_list_verification');
    const verifiedIdent=str(verified.ident??verified.reference);
    if(/^[A-Za-z0-9_-]{1,128}$/.test(verifiedIdent))reference=verifiedIdent;
    const verifiedRef=str(verified.customer_ref??verified.customerRef);
    const status=str(verified.Status??verified.status).toLowerCase();
    const matches=check.ok&&int(verified.id)===vendorOrderId
     &&(verifiedRef?verifiedRef===x.ref:true)
     &&int(verified.network)===q.networkId&&int(verified.plan)===q.planId
     &&str(verified.mobile_number??verified.phone)===x.phone
     &&cents(verified.plan_amount??verified.amount)===q.cost;
    if(matches&&status==='failed'&&await refundVerifiedProviderFailure(db,x.ref,check.status,verified,{networkId:q.networkId,planId:q.planId,phone:x.phone,cost:q.cost,vendorOrderId}))return 'refunded';
    confirmed=matches&&['successful','success'].includes(status);
    outcome='pending_unconfirmed';
   }
  }else{
   const verifyPath='/api/data/'+vendorOrderId;
   const check=await fetch('https://www.alrahuzdata.com.ng'+verifyPath,{method:'GET',headers:{Authorization:'Token '+process.env.ALRAHUZ_API_TOKEN,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
   const verifyBody=await check.text();
   let verifyDecoded:unknown={};try{verifyDecoded=JSON.parse(verifyBody);}catch{verifyDecoded={raw:verifyBody};}
   const verified=payload(verifyDecoded);
   await logProvider(db,x.ref,verifyPath,check.status,verifyBody,verified,'verification_response');
   const verifiedIdent=str(verified.ident??verified.reference);
   if(/^[A-Za-z0-9_-]{1,128}$/.test(verifiedIdent))reference=verifiedIdent;
   const verifiedCustomerRef=str(verified.customer_ref??verified.customerRef);
   const status=str(verified.Status??verified.status).toLowerCase();
   const matches=check.ok
    &&int(verified.id)===vendorOrderId
    &&(!verifiedCustomerRef||verifiedCustomerRef===x.ref)
    &&(!str(matchedPurchase.customer_ref??matchedPurchase.customerRef)||str(matchedPurchase.customer_ref??matchedPurchase.customerRef)===x.ref)
    &&int(verified.network)===q.networkId
    &&int(verified.plan)===q.planId
    &&str(verified.mobile_number??verified.phone)===x.phone
    &&cents(verified.plan_amount??verified.amount)===q.cost;
   if(matches&&status==='failed'&&await refundVerifiedProviderFailure(db,x.ref,check.status,verified,{networkId:q.networkId,planId:q.planId,phone:x.phone,cost:q.cost,vendorOrderId}))return 'refunded';
   confirmed=matches&&['successful','success'].includes(status);
   outcome='pending_unconfirmed';
  }
  const result=await db.rpc('sayyeed_alrahuz_record',{r:x.ref,t:reference,vendor_id:vendorOrderId,confirmed});
  if(!result.error&&result.data==='success')return 'success';
  return outcome;
 }catch{/* Unknown provider outcome remains pending; never debit again or auto-refund. */}
 const result=await db.rpc('sayyeed_alrahuz_record',{r:x.ref,t:reference,vendor_id:vendorOrderId,confirmed});
 if(!result.error&&result.data==='success')return 'success';
 return outcome;
}
