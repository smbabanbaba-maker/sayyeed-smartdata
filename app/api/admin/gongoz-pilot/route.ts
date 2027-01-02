import {createHmac} from 'node:crypto';
import {operator} from '../../../../lib/faiz-operator';
import {readPricing,dataMarkup,priceKobo,isOpen} from '../../../../lib/pricing-policy';
import {checkGongozUser,getGongozDataTransaction,getGongozDataTransactions,submitGongozData} from '../../../../lib/gongoz';
import {gongozDataPlans,gongozNetworkIds} from '../../../../lib/gongoz-catalog';
import {isTransactionPin} from '../../../../lib/transaction-pin';

export const dynamic='force-dynamic';
export const maxDuration=45;
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const phoneOK=(v:unknown)=>typeof v==='string'&&/^0[789][0-9]{9}$/.test(v);

export async function GET(req:Request){
 const auth=await operator(req);if(!auth)return reply({error:'Not authorized'},403);
 try{
  const [policy,provider]=await Promise.all([readPricing(auth.db),checkGongozUser()]);
  const pending=await auth.db.from('sayyeed_gongoz_orders').select('order_ref').is('checked_at',null).limit(1);
  if(pending.error)return reply({state:'unavailable',message:'Order readiness could not be checked.'},503);
  const enabled=process.env.GONGOZ_ADMIN_PILOT_ENABLED==='true';
  return reply({
   state:enabled&&provider.authenticated&&isOpen(policy,'Data')&&!pending.data?.length?'ready':'not_ready',
   pilot_enabled:enabled,provider_configured:provider.configured,provider_authenticated:provider.authenticated,
   policy_open:isOpen(policy,'Data'),pending_order:!!pending.data?.length,
   purchase_performed:false,wallet_changed:false,
   message:'Owner-only GONGOZ pilot. One order at a time; provider confirmation is required before settlement or refund.'
  });
 }catch{return reply({state:'unavailable',purchase_performed:false,wallet_changed:false},503);}
}

export async function POST(req:Request){
 const auth=await operator(req);if(!auth)return reply({error:'Not authorized'},403);
 if(process.env.GONGOZ_ADMIN_PILOT_ENABLED!=='true')return reply({state:'disabled',message:'GONGOZ admin pilot is not enabled.'},503);
 try{
  const x=await req.json();
  if(x?.action==='reconcile'){
   const pending=await auth.db.from('sayyeed_gongoz_orders')
    .select('order_ref,supplier_cost,provider_order_id,provider_ident,checked_at')
    .is('checked_at',null).limit(10);
   if(pending.error)return reply({state:'unavailable',message:'Pending order records could not be read.'},503);
   if(!pending.data?.length)return reply({state:'clear',matched:0,message:'No unresolved GONGOZ pilot order was found.'});
   const refs=pending.data.map(v=>v.order_ref);
   const parents=await auth.db.from('sayyeed_orders')
    .select('ref,network,phone,plan,state')
    .in('ref',refs);
   if(parents.error)return reply({state:'unavailable',message:'Order details could not be read.'},503);
   const txs=await getGongozDataTransactions();
   const matches=[];
   for(const p of parents.data||[]){
    const row=pending.data.find(v=>v.order_ref===p.ref);
    if(!row||row.provider_order_id||row.provider_ident||row.checked_at)continue;
    const networkId=gongozNetworkIds[String(p.network||'').toUpperCase() as keyof typeof gongozNetworkIds];
    const found=txs.filter(t=>t.network===networkId&&t.plan===Number(p.plan)&&t.mobileNumber===p.phone&&t.planAmountKobo===Number(row.supplier_cost));
    if(found.length===1)matches.push({parent:p,stored:row,transaction:found[0]});
   }
   if(matches.length!==1){
    return reply({state:matches.length?'review':'pending',matched:matches.length,message:matches.length?'More than one provider transaction matched. No wallet change was made.':'No exact GONGOZ transaction match was found. The order remains pending; no second purchase was sent and no wallet change was made.'},202);
   }
   const match=matches[0],v=match.transaction;
   if(!v.ident)return reply({state:'review',matched:1,message:'A candidate transaction was found but has no provider ident. No wallet change was made.'},409);
   const detail=await getGongozDataTransaction(v.id);
   if(detail.id!==v.id||detail.ident!==v.ident||detail.network!==v.network||detail.plan!==v.plan||detail.mobileNumber!==v.mobileNumber||detail.planAmountKobo!==v.planAmountKobo)
    return reply({state:'review',matched:1,message:'Provider detail lookup did not exactly match the candidate. No wallet change was made.'},409);
   const attached=await auth.db.rpc('sayyeed_gongoz_attach_provider',{r:match.parent.ref,provider_id:detail.id,ident:detail.ident});
   if(attached.error||!['attached','existing'].includes(attached.data))
    return reply({state:'review',matched:1,message:'Provider transaction was found but could not be safely attached. No wallet change was made.'},503);
   const settled=await auth.db.rpc('sayyeed_gongoz_verify_and_settle',{r:match.parent.ref,provider_id:detail.id,ident:detail.ident,network_id:detail.network,plan_id:detail.plan,phone:detail.mobileNumber,amount_kobo:detail.planAmountKobo,provider_status:detail.status});
   if(settled.error)return reply({state:'review',matched:1,message:'Provider match saved, but wallet reconciliation requires review.'},503);
   return reply({state:settled.data||'pending',matched:1,verified:true,message:'One exact GONGOZ transaction matched and was reconciled.'});
  }
  const planId=Number(x?.planId);
  if(!uuid(x?.ref)||!phoneOK(x?.phone)||!isTransactionPin(x?.pin)||!Number.isSafeInteger(planId)||typeof x?.ported!=='boolean')
   return reply({error:'Invalid pilot request.'},400);
  const plan=gongozDataPlans.find(p=>p.id===planId);
  if(!plan||!Object.hasOwn(gongozNetworkIds,plan.network))return reply({error:'Plan is not in the approved GONGOZ catalogue.'},400);
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  if(!secret)return reply({error:'PIN verification is unavailable.'},503);
  const digest='v2:'+createHmac('sha256',secret).update('sayyeed-pin-v2:'+auth.uid+':'+x.pin).digest('hex');
  const policy=await readPricing(auth.db);
  if(!isOpen(policy,'Data'))return reply({state:'paused',message:'Data sales are paused by pricing policy.'},409);
  const provider=await checkGongozUser();
  if(!provider.authenticated)return reply({state:'unavailable',message:'GONGOZ authentication could not be confirmed. No wallet change was made.'},503);
  const supplierKobo=plan.cost*100;
  const retailKobo=priceKobo(supplierKobo,dataMarkup(policy,'alrahuz'));
  if(!Number.isSafeInteger(supplierKobo)||supplierKobo<=0||supplierKobo>1000000)return reply({error:'Plan is outside the pilot spending cap.'},400);
  const reserve=await auth.db.rpc('sayyeed_gongoz_reserve',{
   u:auth.uid,r:x.ref,d:digest,p:x.phone,n:plan.network,b:plan.id,k:retailKobo,c:supplierKobo
  });
  if(reserve.error)return reply({state:'unavailable',message:'Wallet reservation could not be confirmed.'},503);
  if(reserve.data!=='reserved'&&reserve.data!=='pending')return reply({state:reserve.data||'disabled',message:'Pilot reservation was not accepted.'},409);
  const {data:stored,error:storedError}=await auth.db.from('sayyeed_gongoz_orders')
   .select('provider_order_id,provider_ident,submission_started_at,checked_at').eq('order_ref',x.ref).maybeSingle();
  if(storedError||!stored)return reply({state:'review',message:'Reserved order metadata is unavailable. Do not retry with a new reference.'},503);
  if(stored.checked_at)return reply({state:'closed',message:'This order reference is already closed.'},409);
  if(stored.provider_order_id&&stored.provider_ident){
   const detail=await getGongozDataTransaction(Number(stored.provider_order_id));
   if(detail.id!==stored.provider_order_id||detail.ident!==stored.provider_ident||detail.network!==gongozNetworkIds[plan.network as keyof typeof gongozNetworkIds]||detail.plan!==plan.id||detail.mobileNumber!==x.phone||detail.planAmountKobo!==supplierKobo)
    return reply({state:'review',message:'Provider details do not exactly match the saved order. No wallet settlement was made.'},409);
   const settled=await auth.db.rpc('sayyeed_gongoz_verify_and_settle',{r:x.ref,provider_id:detail.id,ident:detail.ident,network_id:detail.network,plan_id:detail.plan,phone:detail.mobileNumber,amount_kobo:detail.planAmountKobo,provider_status:detail.status});
   if(settled.error)return reply({state:'review',message:'Provider matched, but settlement requires reconciliation.'},503);
   return reply({state:settled.data||'pending',verified:true});
  }
  if(stored.submission_started_at)return reply({state:'pending',message:'A submission was already started. Check this same order reference; do not submit again.'},202);
  const started=await auth.db.rpc('sayyeed_gongoz_start_submission',{r:x.ref});
  if(started.error||started.data!==true)return reply({state:'pending',message:'This order is already being processed. Do not retry.'},202);
  let submitted;
  try{submitted=await submitGongozData({network:gongozNetworkIds[plan.network as keyof typeof gongozNetworkIds],phone:x.phone,planId:plan.id,ported:x.ported});}
  catch{return reply({state:'pending',message:'GONGOZ response was not safely confirmed. The order remains reserved; check the same reference before retrying.'},202);}
  if(!submitted.transaction)return reply({state:'pending',message:'GONGOZ did not return a verifiable transaction ID. The order remains reserved for reconciliation; no refund was made.'},202);
  const v=submitted.transaction;
  if(v.network!==gongozNetworkIds[plan.network as keyof typeof gongozNetworkIds]||v.plan!==plan.id||v.mobileNumber!==x.phone||v.planAmountKobo!==supplierKobo||!v.ident)
   return reply({state:'review',message:'GONGOZ transaction details did not match the reserved order. No refund was made.'},409);
  const attached=await auth.db.rpc('sayyeed_gongoz_attach_provider',{r:x.ref,provider_id:v.id,ident:v.ident});
  if(attached.error||!['attached','existing'].includes(attached.data))return reply({state:'review',message:'Provider reference could not be safely attached. Do not submit again.'},503);
  const detail=await getGongozDataTransaction(v.id);
  if(detail.id!==v.id||detail.ident!==v.ident||detail.network!==v.network||detail.plan!==v.plan||detail.mobileNumber!==v.mobileNumber||detail.planAmountKobo!==v.planAmountKobo)
   return reply({state:'review',message:'GONGOZ detail lookup did not match the submitted transaction. No refund was made.'},409);
  const settled=await auth.db.rpc('sayyeed_gongoz_verify_and_settle',{r:x.ref,provider_id:detail.id,ident:detail.ident,network_id:detail.network,plan_id:detail.plan,phone:detail.mobileNumber,amount_kobo:detail.planAmountKobo,provider_status:detail.status});
  if(settled.error)return reply({state:'review',message:'Provider details matched, but settlement needs reconciliation.'},503);
  return reply({state:settled.data||'pending',verified:true});
 }catch{return reply({state:'unavailable',message:'GONGOZ pilot is unavailable. Check the same order reference before retrying.'},503);}
}
