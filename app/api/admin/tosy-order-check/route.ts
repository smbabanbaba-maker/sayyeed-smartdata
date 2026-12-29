import {operator} from '../../../../lib/faiz-operator';
import {getTosyDataTransaction} from '../../../../lib/tosy';

export const dynamic='force-dynamic';
export const maxDuration=30;
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const networkId=(v:string)=>({MTN:1,GLO:2,'9MOBILE':3,AIRTEL:4} as Record<string,number>)[v]??null;

type TosyDetail={id:number;ident:string|null;network:number|null;plan:number|null;mobileNumber:string|null;planAmountKobo:number|null;status:'success'|'failed'|'pending'|'unknown'};
async function inspect(auth:NonNullable<Awaited<ReturnType<typeof operator>>>,ref:string):Promise<Response|{verified:TosyDetail}>{
 const {data:row,error}=await auth.db.from('sayyeed_data_orders')
  .select('order_ref,processor,supplier_cost,provider_order_id,provider_ident,verified_provider_status,verified_at,checked_at,reported_state')
  .eq('order_ref',ref).maybeSingle();
 if(error||!row)return reply({error:'TOSY order not found'},404);
 if(row.processor!=='tosy'||!row.provider_order_id||!row.provider_ident)
  return reply({state:'pending',verified:false,message:'No complete provider reference is stored. Do not submit another purchase.'},409);
 const {data:order,error:orderError}=await auth.db.from('sayyeed_orders')
  .select('service,phone,network,plan,state').eq('ref',ref).maybeSingle();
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
 const refValue=body&&typeof body==='object'?(body as Record<string,unknown>).ref:'';
 if(!uuid(refValue))return reply({error:'Invalid order reference'},400);
 const ref=refValue as string;
 const checked=await inspect(auth,ref);
 if(checked.response)return checked.response;
 if(!['success','failed','pending','unknown'].includes(checked.verified.status))return reply({state:'review',verified:false},409);
 if(checked.verified.status==='pending'||checked.verified.status==='unknown')return reply({state:'pending',verified:true},202);
 const settled=await auth.db.rpc('sayyeed_tosy_verify_and_settle',{
  r:ref,provider_id:checked.verified.id,ident:checked.verified.ident,
  network_id:checked.verified.network,plan_id:checked.verified.plan,
  phone:checked.verified.mobileNumber,amount_kobo:checked.verified.planAmountKobo,
  provider_status:checked.verified.status
 });
 if(settled.error)return reply({state:'review',verified:true,message:'Provider is verified but wallet settlement needs reconciliation.'},503);
 return reply({state:settled.data||'review',verified:true,exact_match:true});
}
