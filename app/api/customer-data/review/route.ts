import {operator} from '../../../../lib/faiz-operator';
import {getGongozDataTransaction} from '../../../../lib/gongoz';
export const dynamic='force-dynamic';
export const maxDuration=20;
const reply=(payload:object,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
const integer=(v:unknown)=>typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v)?Number(v):NaN;
const kobo=(v:unknown)=>{if(typeof v!=='number'&&!(typeof v==='string'&&/^\d+(\.\d{1,2})?$/.test(v)))return -1;const n=Number(v)*100;return Number.isSafeInteger(Math.round(n))&&Math.abs(n-Math.round(n))<1e-5?Math.round(n):-1;};
export async function GET(req:Request){
 try{
  const auth=await operator(req);if(!auth)return reply({error:'Not authorized.'},403);
  const {data,error}=await auth.db.from('sayyeed_gongoz_orders').select('order_ref,provider_order_id,provider_ident,verified_provider_status,created_at,checked_at').order('created_at',{ascending:false}).limit(40);
  if(error)return reply({error:'Status unavailable.'},503);
  const orders=[];
  for(const row of data){
   const order=await auth.db.from('sayyeed_orders').select('state,phone,cost,network,plan,service').eq('ref',row.order_ref).single();
   if(order.error)return reply({error:'Status unavailable.'},503);
   orders.push({ref:row.order_ref,reference:row.provider_ident,processor:'gongoz',reported:row.verified_provider_status||'awaiting_provider_confirmation',state:order.data.state,recipient:'•••••••'+order.data.phone.slice(-4),cost:order.data.cost,network:order.data.network,ready:!!row.provider_order_id&&!!row.provider_ident&&Date.parse(row.created_at)<=Date.now()-120000});
  }
  return reply({orders});
 }catch{return reply({error:'Status unavailable.'},503)}
}
export async function POST(req:Request){
 try{
  const auth=await operator(req);if(!auth)return reply({error:'Not authorized.'},403);
  const x=await req.json();
  if(x?.action!=='verify'||typeof x.ref!=='string'||!/^[0-9a-f-]{36}$/i.test(x.ref))return reply({error:'Invalid verification request.'},400);
  const {data:g,error:ge}=await auth.db.from('sayyeed_gongoz_orders').select('provider_order_id,provider_ident,supplier_cost,checked_at').eq('order_ref',x.ref).maybeSingle();
  if(ge||!g)return reply({error:'GONGOZ order not found.'},404);
  if(!g.provider_order_id||!g.provider_ident)return reply({state:'pending',verified:false,reason:'GONGOZ has not returned a verifiable transaction reference. No wallet change was made.'},202);
  const detail=await getGongozDataTransaction(Number(g.provider_order_id));
  const order=await auth.db.from('sayyeed_orders').select('phone,service,state,network,plan').eq('ref',x.ref).single();
  if(order.error||order.data.service!=='Data'||order.data.state!=='pending')return reply({state:order.data?.state??'review',verified:false,reason:'Order is not in a verifiable pending state.'},409);
  const networks:Record<string,number>={MTN:1,GLO:2,'9MOBILE':3,AIRTEL:4,SMILE:6};
  const matches=detail.id===Number(g.provider_order_id)&&detail.ident===g.provider_ident&&detail.network===networks[order.data.network]&&detail.plan===Number(order.data.plan)&&detail.mobileNumber===order.data.phone&&detail.planAmountKobo===Number(g.supplier_cost);
  if(!matches)return reply({state:'review',verified:false,reason:'GONGOZ transaction details did not match. No wallet change was made.'},409);
  const settled=await auth.db.rpc('sayyeed_gongoz_verify_and_settle',{r:x.ref,provider_id:detail.id,ident:detail.ident,network_id:detail.network,plan_id:detail.plan,phone:detail.mobileNumber,amount_kobo:detail.planAmountKobo,provider_status:detail.status});
  if(settled.error)return reply({state:'review',verified:true,reason:'Settlement requires reconciliation.'},503);
  return reply({state:settled.data||'pending',verified:true,reason:'GONGOZ transaction was checked.'});
 }catch{return reply({error:'Verification unavailable.'},503)}
}
