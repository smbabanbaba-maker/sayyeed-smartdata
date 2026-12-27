import {operator} from '../../../../lib/faiz-operator';
export const dynamic='force-dynamic';
const reply=(payload:object,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function GET(req:Request){
 try{
  const auth=await operator(req);if(!auth)return reply({error:'Not authorized.'},403);
  const {data,error}=await auth.db.from('sayyeed_alrahuz_orders').select('order_ref,vendor_reference,reported_state,created_at,checked_at').order('created_at',{ascending:false}).limit(40);
  if(error)return reply({error:'Status unavailable.'},503);
  const orders=[];
  for(const row of data){
   const order=await auth.db.from('sayyeed_orders').select('state,phone,cost,network,plan,service').eq('ref',row.order_ref).single();
   if(order.error)return reply({error:'Status unavailable.'},503);
   orders.push({ref:row.order_ref,reference:row.vendor_reference,processor:'alrahuz',reported:row.reported_state,state:order.data.state,recipient:'•••••••'+order.data.phone.slice(-4),cost:order.data.cost,network:order.data.network,ready:Date.parse(row.created_at)<=Date.now()-120000});
  }
  return reply({orders});
 }catch{return reply({error:'Status unavailable.'},503)}
}
export async function POST(req:Request){
 try{
  const auth=await operator(req);if(!auth)return reply({error:'Not authorized.'},403);
  const x=await req.json();
  if(x?.verified!==true||typeof x.ref!=='string'||!/^[0-9a-f-]{36}$/i.test(x.ref)||!['success','refunded'].includes(x.outcome))return reply({error:'Confirm the verified outcome.'},400);
  const result=await auth.db.rpc('sayyeed_alrahuz_data_review',{r:x.ref,outcome:x.outcome});
  if(result.error)return reply({error:'Review unavailable.'},503);
  return reply({state:result.data},result.data==='waiting'?409:200);
 }catch{return reply({error:'Review unavailable.'},503)}
}
