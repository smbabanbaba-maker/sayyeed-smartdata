import {operator} from '../../../../lib/faiz-operator';
import {readTosyWallet} from '../../../../lib/tosy';
export const dynamic='force-dynamic';
const reply=(payload:object,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function GET(req:Request){
 try{
  const auth=await operator(req);if(!auth)return reply({error:'Not authorized.'},403);
  const [launch,old,limits,tosyBalance,alrahuz]=await Promise.all([
   auth.db.from('sayyeed_data_orders').select('order_ref,processor,vendor_reference,reported_state,created_at,checked_at,provider_http_status,provider_response_state,provider_error_code,provider_error_detail').order('created_at',{ascending:false}).limit(40),
   auth.db.from('sayyeed_first_data_checkout').select('order_ref,vendor_reference,reported_state,created_at,checked_at').eq('slot',1).maybeSingle(),
   auth.db.from('sayyeed_data_limits').select('processor,remaining_kobo').eq('processor','tosy'),
   readTosyWallet(),
   auth.db.from('sayyeed_alrahuz_orders').select('order_ref,vendor_reference,reported_state,created_at,checked_at').order('created_at',{ascending:false}).limit(40)
  ]);
  if(launch.error||old.error||limits.error||alrahuz.error)return reply({error:'Status unavailable.'},503);
  const rows=[...launch.data.map(l=>({...l,legacy:false})),...(old.data?[{...old.data,processor:'faiz',legacy:true,provider_http_status:null,provider_response_state:null,provider_error_code:null,provider_error_detail:null}]:[]),...alrahuz.data.map(l=>({...l,processor:'alrahuz',legacy:false,provider_http_status:null,provider_response_state:null,provider_error_code:null}))];
  const orders=[];
  for(const l of rows){
   const order=await auth.db.from('sayyeed_orders').select('state,phone,cost,network,plan,service').eq('ref',l.order_ref).single();
   if(order.error)return reply({error:'Status unavailable.'},503);
   if(l.processor==='alrahuz'&&order.data.service!=='Data')continue;
   orders.push({ref:l.order_ref,reference:l.vendor_reference,processor:l.processor,legacy:l.legacy,reported:l.reported_state,providerHttpStatus:l.provider_http_status??null,providerResponseState:l.provider_response_state??null,providerErrorCode:l.provider_error_code??null,providerErrorDetail:(l as {provider_error_detail?:string|null}).provider_error_detail??null,state:order.data.state,recipient:'•••••••'+order.data.phone.slice(-4),cost:order.data.cost,network:order.data.network,ready:Date.parse(l.created_at)<=Date.now()-120000});
  }
  return reply({orders,limits:limits.data,tosyBalance});
 }catch{return reply({error:'Status unavailable.'},503)}
}
export async function POST(req:Request){
 try{
  const auth=await operator(req);if(!auth)return reply({error:'Not authorized.'},403);
  const x=await req.json();
  if(x?.action==='budget'){
   if(x.verified!==true||x.processor!=='tosy'||!Number.isSafeInteger(x.kobo)||x.kobo<0||x.kobo>5000000)return reply({error:'Confirm available supplier funds.'},400);
   // No wallet entry or actual supplier transfer is made; this is a spending ceiling.
   const result=await auth.db.from('sayyeed_data_limits').update({remaining_kobo:x.kobo,updated_at:new Date().toISOString()}).eq('processor',x.processor).select('processor').single();
   return result.error?reply({error:'Budget unavailable.'},503):reply({saved:true});
  }
  if(x?.verified!==true||typeof x.ref!=='string'||!/^[0-9a-f-]{36}$/i.test(x.ref)||!['success','refunded'].includes(x.outcome))return reply({error:'Confirm the verified outcome.'},400);
  const result=await auth.db.rpc(x.processor==='alrahuz'?'sayyeed_alrahuz_data_review':x.legacy===true?'sayyeed_first_data_review':'sayyeed_data_review',{r:x.ref,outcome:x.outcome});
  if(result.error)return reply({error:'Review unavailable.'},503);
  return reply({state:result.data},result.data==='waiting'?409:200);
 }catch{return reply({error:'Review unavailable.'},503)}
}
