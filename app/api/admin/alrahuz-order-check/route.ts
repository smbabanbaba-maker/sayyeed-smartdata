import {operator} from '../../../../lib/faiz-operator';
export const dynamic='force-dynamic';
export const maxDuration=45;
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const str=(v:unknown)=>typeof v==='string'?v.trim():'';
const num=(v:unknown)=>typeof v==='number'||typeof v==='string'&&/^\\d+$/.test(v)?Number(v):NaN;
const amountKobo=(v:unknown)=>{if(typeof v!=='number'&&!(typeof v==='string'&&/^\\d+(\\.\\d{1,2})?$/.test(v)))return -1;const n=Number(v)*100;return Number.isSafeInteger(Math.round(n))&&Math.abs(n-Math.round(n))<1e-5?Math.round(n):-1;};
function unwrap(v:unknown){let x=obj(v);for(let i=0;i<4;i++){const next=[x.data,x.result,x.order].map(obj).find(y=>Object.keys(y).length);if(!next)break;x=next;}return x;}
export async function GET(req:Request){
 const auth=await operator(req);if(!auth)return reply({error:'Not authorized'},403);
 const ref=new URL(req.url).searchParams.get('ref')||'';
 if(!/^[0-9a-f-]{36}$/i.test(ref))return reply({error:'Invalid order reference'},400);
 const token=process.env.ALRAHUZ_API_TOKEN;
 if(!token)return reply({error:'ALRAHUZ token is not configured in Production'},503);
 try{
  const {data:order,error}=await auth.db.from('sayyeed_alrahuz_orders').select('order_ref,supplier_cost,vendor_reference,vendor_order_id,expected_network_id,expected_plan_id,reported_state,checked_at,sayyeed_orders!inner(phone,service,state,cost)').eq('order_ref',ref).maybeSingle();
  if(error||!order)return reply({error:'Order not found'},404);
  const parent=Array.isArray(order.sayyeed_orders)?order.sayyeed_orders[0]:order.sayyeed_orders;
  if(!parent||parent.service!=='Data')return reply({error:'Not a data order'},400);
  const expected={customer_ref:ref,phone:str(parent.phone),network_id:num(order.expected_network_id),plan_id:num(order.expected_plan_id),amount_kobo:num(order.supplier_cost)};
  let matched:Record<string,unknown>|null=null,pages=0,hasMore=false;
  for(let page=1;page<=20;page++){
   const url='https://www.alrahuzdata.com.ng/api/data/?page='+page;
   const response=await fetch(url,{headers:{Authorization:'Token '+token,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
   if(!response.ok)return reply({error:'ALRAHUZ history request failed',http_status:response.status,pages_checked:pages},502);
   let decoded:unknown;try{decoded=await response.json();}catch{return reply({error:'ALRAHUZ returned invalid JSON',pages_checked:pages},502);}
   const root=obj(decoded),data=obj(root.data),results=Array.isArray(root.results)?root.results:Array.isArray(data.results)?data.results:[];
   pages++;
   for(const item of results){const row=obj(item);if(str(row.customer_ref??row.customerRef)===ref){matched=row;break;}}
   if(matched)break;
   const next=root.next??data.next;
   if(!next){hasMore=false;break;}
   hasMore=true;
  }
  if(!matched)return reply({status:'not_found_in_checked_history',pages_checked:pages,more_pages_may_exist:hasMore,order:{reference:ref,phone:expected.phone,plan_id:expected.plan_id,reported_state:order.reported_state,checked_at:order.checked_at},instruction:'Not proof of failure. Do not refund or retry based on this result alone.'});
  const id=num(matched.id??matched.order_id??matched.transaction_id),ident=str(matched.ident??matched.reference);
  const fields={id:Number.isSafeInteger(id)?id:null,ident:ident||null,customer_ref:str(matched.customer_ref??matched.customerRef)||null,phone:str(matched.mobile_number??matched.phone),network:num(matched.network),plan:num(matched.plan),amount_kobo:amountKobo(matched.plan_amount??matched.amount),status:str(matched.Status??matched.status).toLowerCase()};
  const exact=fields.customer_ref===ref&&fields.phone===expected.phone&&fields.network===expected.network_id&&fields.plan===expected.plan_id&&fields.amount_kobo===expected.amount_kobo;
  let verified:Record<string,unknown>|null=null,verifyHttp:number|null=null;
  if(Number.isSafeInteger(id)&&id>0){
   const check=await fetch('https://www.alrahuzdata.com.ng/api/data/'+id+'/',{headers:{Authorization:'Token '+token,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
   verifyHttp=check.status;
   if(check.ok){try{verified=unwrap(await check.json());}catch{verified=null;}}
  }
  const verifiedStatus=str(verified?.Status??verified?.status).toLowerCase();
  const verifiedMatch=!!verified&&num(verified.id??verified.order_id)===id&&str(verified.customer_ref??verified.customerRef)===ref&&str(verified.mobile_number??verified.phone)===expected.phone&&num(verified.network)===expected.network_id&&num(verified.plan)===expected.plan_id&&amountKobo(verified.plan_amount??verified.amount)===expected.amount_kobo;
  const status=verifiedMatch?verifiedStatus:fields.status;
  return reply({status:'found',pages_checked:pages,exact_match:exact,order:fields,detail_http_status:verifyHttp,detail_match:verifiedMatch,detail_status:verifiedStatus||null,verified_success:verifiedMatch&&['success','successful'].includes(verifiedStatus),verified_failure:verifiedMatch&&['failed','failure'].includes(verifiedStatus),instruction:'Read-only check only. No wallet debit, refund, or purchase was performed.'});
 }catch{return reply({error:'ALRAHUZ check unavailable'},503);}
}
