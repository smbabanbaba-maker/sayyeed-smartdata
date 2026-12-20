import {operator} from '../../../../lib/faiz-operator';
export const dynamic='force-dynamic';
const reply=(payload:object,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function GET(req:Request){
 try{
  const auth=await operator(req);if(!auth)return reply({error:'Not authorized.'},403);
  const launch=await auth.db.from('sayyeed_first_data_checkout').select('order_ref,vendor_reference,reported_state,created_at,checked_at').eq('slot',1).maybeSingle();
  if(launch.error)return reply({error:'Status unavailable.'},503);
  if(!launch.data)return reply({order:null});
  const order=await auth.db.from('sayyeed_orders').select('state,phone,cost').eq('ref',launch.data.order_ref).single();
  if(order.error)return reply({error:'Status unavailable.'},503);
  return reply({order:{ref:launch.data.order_ref,reference:launch.data.vendor_reference,reported:launch.data.reported_state,state:order.data.state,recipient:'•••••••'+order.data.phone.slice(-4),cost:order.data.cost,ready:Date.parse(launch.data.created_at)<=Date.now()-120000}});
 }catch{return reply({error:'Status unavailable.'},503)}
}
export async function POST(req:Request){
 try{
  const auth=await operator(req);if(!auth)return reply({error:'Not authorized.'},403);
  const x=await req.json();
  if(x?.verified!==true||typeof x.ref!=='string'||!/^[0-9a-f-]{36}$/i.test(x.ref)||!['success','refunded'].includes(x.outcome))return reply({error:'Confirm the verified outcome.'},400);
  const result=await auth.db.rpc('sayyeed_first_data_review',{r:x.ref,outcome:x.outcome});
  if(result.error)return reply({error:'Review unavailable.'},503);
  return reply({state:result.data},result.data==='waiting'?409:200);
 }catch{return reply({error:'Review unavailable.'},503)}
}
