import {operator} from '../../../../lib/faiz-operator';
import {getTosyDataTransaction} from '../../../../lib/tosy';

export const dynamic='force-dynamic';
export const maxDuration=30;
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const networkId=(v:string)=>({MTN:1,GLO:2,'9MOBILE':3,AIRTEL:4} as Record<string,number>)[v]??null;

type TosyDetail={id:number;ident:string|null;network:number|null;plan:number|null;mobileNumber:string|null;planAmountKobo:number|null;status:'success'|'failed'|'pending'|'unknown'};
async function inspect(auth:NonNullable<Awaited<ReturnType<typeof operator>>>,ref:string):Promise<Response|{verified:TosyDetail}>{
 const orderRef=ref as string;
 const {data:row,error}=await auth.db.from('sayyeed_data_orders')
  .select('order_ref,processor,supplier_cost,provider_order_id,provider_ident,verified_provider_status,verified_at,checked_at,reported_state')
  .eq('order_ref',orderRef).maybeSingle();
 if(error||!row)return reply({error:'TOSY order not found'},404);
 if(row.processor!=='tosy'||!row.provider_order_id||!row.provider_ident)
  return reply({state:'pending',verified:false,message:'No complete provider reference is stored. Do not submit another purchase.'},409);
 const {data:order,error:orderError}=await auth.db.from('sayyeed_orders')
  .select('service,phone,network,plan,state').eq('ref',orderRef).maybeSingle();
 if(orderError||!order||order.service!=='Data')return reply({error:'Matching data order not found'},404);
 const result=await getTosyDataTransaction(Number(row.provider_order_id));
 if(result.ok===false)return reply({state:'pending',verified:false,message:'TOSY detail lookup is unavailable. No wallet change was made.'},202);
 const v=result.data;
 const exact=v.id===Number(row.provider_order_id)
  &&v.ident===row.provider_ident
  &&v.network===networkId(order.network)
  &&v.plan===Number(order.plan)
  &&v.mobileNumber===order.phone
  &&v.planAmountKobo===Number(row.supplier_cost);
 if(!exact)return reply({state:'review',verified:false,message:'TOSY details do not exactly match the saved order. No wallet change was made.'},409);
 return {verified:v};
}

export async function GET(req:Request){
 const auth=await operator(req);if(!auth)return reply({error:'Not authorized'},403);
 const ref=new URL(req.url).searchParams.get('ref')||'';
 if(!uuid(ref))return reply({error:'Invalid order reference'},400);
 const checked=await inspect(auth,ref);
 if(checked instanceof Response)return checked;
 return reply({state:checked.verified.status,verified:true,exact_match:true,provider_order_id:checked.verified.id});
}

export async function POST(req:Request){
 const auth=await operator(req);if(!auth)return reply({error:'Not authorized'},403);
 let body:unknown;try{body=await req.json();}catch{return reply({error:'Invalid request'},400);}
 const x=body&&typeof body==='object'?body as Record<string,unknown>:{};
 const ref=x.ref,providerId=typeof x.provider_id==='number'?x.provider_id:typeof x.provider_id==='string'&&/^\d+$/.test(x.provider_id)?Number(x.provider_id):NaN;
 const ident=typeof x.ident==='string'?x.ident.trim():'';
 if(!uuid(ref)||!Number.isSafeInteger(providerId)||providerId<=0||!/^[-A-Za-z0-9_]{1,128}$/.test(ident))
  return reply({error:'A valid order reference, provider ID and ident are required.'},400);
 const orderRef=ref as string;
 const {data:row,error}=await auth.db.from('sayyeed_data_orders')
  .select('order_ref,processor,supplier_cost,provider_order_id,provider_ident,checked_at')
  .eq('order_ref',orderRef).maybeSingle();
 if(error||!row||row.processor!=='tosy')return reply({error:'TOSY order not found'},404);
 if(row.checked_at)return reply({state:'closed',verified:true},409);
 const {data:order,error:orderError}=await auth.db.from('sayyeed_orders')
  .select('service,phone,network,plan,state').eq('ref',orderRef).maybeSingle();
 if(orderError||!order||order.service!=='Data'||order.state!=='pending')return reply({error:'Order is not pending TOSY data'},409);
 const detail=await getTosyDataTransaction(providerId);
 if(detail.ok===false)return reply({state:'pending',verified:false,message:'TOSY detail lookup is unavailable. No wallet change was made.'},202);
 const v=detail.data;
 const expectedNetwork=networkId(order.network);
 const exact=v.id===providerId&&v.ident===ident&&v.network===expectedNetwork
  &&v.plan===Number(order.plan)&&v.mobileNumber===order.phone
  &&v.planAmountKobo===Number(row.supplier_cost);
 if(!exact)return reply({state:'review',verified:false,message:'Provider identity, phone, network, plan or amount did not match. No wallet change was made.'},409);
 const attached=await auth.db.rpc('sayyeed_tosy_attach_provider',{r:orderRef,provider_id:providerId,ident});
 if(attached.error||!['attached','existing'].includes(attached.data))
  return reply({state:'review',verified:false,message:'Provider reference could not be safely attached. No wallet change was made.'},409);
 if(!['success','failed','pending','unknown'].includes(v.status))return reply({state:'review',verified:false},409);
 if(v.status==='pending'||v.status==='unknown')return reply({state:'pending',verified:true,exact_match:true},202);
 const settled=await auth.db.rpc('sayyeed_tosy_verify_and_settle',{
  r:orderRef,provider_id:v.id,ident:v.ident,network_id:v.network,plan_id:v.plan,
  phone:v.mobileNumber,amount_kobo:v.planAmountKobo,provider_status:v.status
 });
 if(settled.error)return reply({state:'review',verified:true,message:'Provider is verified but wallet settlement needs reconciliation.'},503);
 return reply({state:settled.data||'review',verified:true,exact_match:true});
}
