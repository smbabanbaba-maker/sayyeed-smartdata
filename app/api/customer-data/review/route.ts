import {operator} from '../../../../lib/faiz-operator';
export const dynamic='force-dynamic';
export const maxDuration=20;
const reply=(payload:object,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
const integer=(v:unknown)=>typeof v==='number'||typeof v==='string'&&/^\d+$/.test(v)?Number(v):NaN;
const kobo=(v:unknown)=>{if(typeof v!=='number'&&!(typeof v==='string'&&/^\d+(\.\d{1,2})?$/.test(v)))return -1;const n=Number(v)*100;return Number.isSafeInteger(Math.round(n))&&Math.abs(n-Math.round(n))<1e-5?Math.round(n):-1;};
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
  if(x?.action==='verify'){
   if(typeof x.ref!=='string'||!/^[0-9a-f-]{36}$/i.test(x.ref))return reply({error:'Invalid order reference.'},400);
   const {data:a,error:ae}=await auth.db.from('sayyeed_alrahuz_orders').select('order_ref,vendor_reference,vendor_order_id,supplier_cost,expected_network_id,expected_plan_id,checked_at,reported_state').eq('order_ref',x.ref).maybeSingle();
   if(ae||!a)return reply({error:'Order not found.'},404);
   // Only terminal verified states are cached. A prior 'review' marker must remain re-verifiable.
   if(a.checked_at&&['success','failed'].includes(text(a.reported_state).toLowerCase()))return reply({state:a.reported_state==='success'?'success':'refunded',verified:true});
   const id=integer(a.vendor_order_id),ident=text(a.vendor_reference),token=process.env.ALRAHUZ_API_TOKEN;
   if(!Number.isSafeInteger(id)||id<=0||!/^[-A-Za-z0-9_]{1,128}$/.test(ident)||!token)return reply({error:'Provider reference or API configuration is missing.'},409);
   const response=await fetch('https://www.alrahuzdata.com.ng/api/data/'+id,{headers:{Authorization:'Token '+token,Accept:'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
   const raw=await response.json().catch(()=>null);
   if(!response.ok||!raw||typeof raw!=='object')return reply({error:'ALRAHUZ verification is temporarily unavailable.'},503);
   const v=(raw as any).data&&typeof (raw as any).data==='object'?(raw as any).data:(raw as any).result&&typeof (raw as any).result==='object'?(raw as any).result:raw;
   const status=text(v.Status??v.status).toLowerCase();
   const order=await auth.db.from('sayyeed_orders').select('phone,service,state').eq('ref',x.ref).single();
   if(order.error||order.data.service!=='Data'||order.data.state!=='pending')return reply({state:order.data?.state??'review',verified:false,reason:'Order is not in a verifiable pending state.'},409);
   const matches=integer(v.id)===id&&text(v.ident)===ident&&integer(v.network)===Number(a.expected_network_id)&&integer(v.plan)===Number(a.expected_plan_id)&&text(v.mobile_number)===order.data.phone&&kobo(v.plan_amount)===Number(a.supplier_cost);
   if(!matches)return reply({state:'review',verified:false,reason:'Provider details did not match the saved order. No wallet change was made.'},409);
   if(['successful','success'].includes(status)){
    const settled=await auth.db.rpc('sayyeed_alrahuz_record',{r:x.ref,t:ident,vendor_id:id,confirmed:true});
    if(settled.error||settled.data!=='success')return reply({state:'review',verified:true,error:'Provider confirms success, but wallet settlement needs review.'},503);
    return reply({state:'success',verified:true});
   }
   if(['failed','failure','fail'].includes(status)){
    const settled=await auth.db.rpc('sayyeed_settle',{r:x.ref,outcome:'refunded'});
    if(settled.error||settled.data!=='refunded')return reply({state:'review',verified:true,error:'Provider confirms failure, but refund needs review.'},503);
    const updated=await auth.db.from('sayyeed_alrahuz_orders').update({reported_state:'failed',checked_at:new Date().toISOString()}).eq('order_ref',x.ref).is('checked_at',null);
    if(updated.error)return reply({state:'refunded',verified:true,error:'Refund recorded; status marker needs reconciliation.'},503);
    return reply({state:'refunded',verified:true});
   }
   return reply({state:'pending',verified:true,providerStatus:status||'unknown',reason:'ALRAHUZ has not reported a final outcome yet.'},202);
  }
  if(x?.verified!==true||typeof x.ref!=='string'||!/^[0-9a-f-]{36}$/i.test(x.ref)||!['success','refunded'].includes(x.outcome))return reply({error:'Invalid review request.'},400);
  return reply({error:'Manual settlement is disabled. Use provider verification.'},403);
 }catch{return reply({error:'Verification unavailable.'},503)}
}
