import {createHmac} from 'node:crypto';
import {operator} from '../../../../lib/faiz-operator';
import {readPricing,dataMarkup,priceKobo,isOpen} from '../../../../lib/pricing-policy';
import {getTosyDataTransaction,readTosyWallet,submitTosyData} from '../../../../lib/tosy';
import {tosyDataPlans,verifiedTosy} from '../../../../lib/tosy-catalog';
import {isTransactionPin} from '../../../../lib/transaction-pin';

export const dynamic='force-dynamic';
export const maxDuration=45;
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const phoneOK=(v:unknown)=>typeof v==='string'&&/^0[789]\\d{9}$/.test(v);
const networkId=1;

export async function GET(req:Request){
 const auth=await operator(req);
 if(!auth)return reply({error:'Not authorized'},403);
 try{
  const [policy,liveBalance]=await Promise.all([readPricing(auth.db),readTosyWallet(true)]);
  const plan=tosyDataPlans.find(p=>p.id===208&&p.network==='MTN');
  if(!plan)return reply({state:'unavailable',message:'Allowlisted TOSY plan is missing.'},503);
  const supplierKobo=plan.cost*100;
  const retailKobo=priceKobo(supplierKobo,dataMarkup(policy));
  const enabled=process.env.TOSY_ADMIN_PILOT_ENABLED==='true';
  const policyOpen=isOpen(policy,'Data · TOSY');
  return reply({
   state:enabled&&policyOpen&&liveBalance!==null&&liveBalance>=supplierKobo?'ready':'not_ready',
   pilot_enabled:enabled,provider_configured:!!process.env.TOSY_API_KEY,
   policy_open:policyOpen,provider_wallet_kobo:liveBalance,
   plan:{id:208,network:'MTN',size:plan.size,validity:plan.validity,supplier_cost_kobo:supplierKobo,retail_price_kobo:retailKobo},
   purchase_performed:false,wallet_changed:false
  });
 }catch{return reply({state:'unavailable',purchase_performed:false,wallet_changed:false},503);}
}

export async function POST(req:Request){
 const auth=await operator(req);
 if(!auth)return reply({error:'Not authorized'},403);
 if(process.env.TOSY_ADMIN_PILOT_ENABLED!=='true')return reply({state:'disabled',message:'TOSY admin pilot is not enabled.'},503);
 try{
  const x=await req.json();
  if(!uuid(x?.ref)||!phoneOK(x?.phone)||!isTransactionPin(x?.pin)||x?.planId!==208||typeof x?.ported!=='boolean')
   return reply({error:'Invalid pilot request. Only the allowlisted MTN 500MB plan is accepted.'},400);
  const plan=tosyDataPlans.find(p=>p.id===208&&p.network==='MTN');
  if(!plan||!verifiedTosy.has(208))return reply({error:'Pilot plan is not allowlisted.'},503);
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  if(!secret)return reply({error:'PIN verification is unavailable.'},503);
  const digest='v2:'+createHmac('sha256',secret).update('sayyeed-pin-v2:'+auth.uid+':'+x.pin).digest('hex');
  const policy=await readPricing(auth.db);
  if(!isOpen(policy,'Data · TOSY'))return reply({state:'paused',message:'TOSY data sales are paused by pricing policy.'},409);
  const supplierKobo=plan.cost*100;
  const retailKobo=priceKobo(supplierKobo,dataMarkup(policy));
  const liveBalance=await readTosyWallet(true);
  if(liveBalance===null)return reply({state:'unavailable',message:'TOSY wallet balance could not be verified. No customer wallet was changed.'},503);
  const reserve=await auth.db.rpc('sayyeed_tosy_reserve',{
   u:auth.uid,r:x.ref,d:digest,p:x.phone,n:'MTN',b:208,k:retailKobo,c:supplierKobo,live_balance:liveBalance
  });
  if(reserve.error)return reply({state:'unavailable',message:'Wallet reservation could not be confirmed.'},503);
  if(reserve.data!=='reserved'&&reserve.data!=='pending')return reply({state:reserve.data||'disabled',message:'Pilot reservation was not accepted.'},409);

  const {data:stored,error:storedError}=await auth.db.from('sayyeed_data_orders')
   .select('provider_order_id,provider_ident,submission_started_at,checked_at,reported_state')
   .eq('order_ref',x.ref).eq('processor','tosy').maybeSingle();
  if(storedError||!stored)return reply({state:'review',message:'Reserved order metadata is unavailable. Do not retry with a new reference.'},503);
  if(stored.checked_at)return reply({state:stored.reported_state==='reported_success'?'success':'review',message:'This reference is already closed.'});
  if(stored.provider_order_id&&stored.provider_ident){
   const detail=await getTosyDataTransaction(Number(stored.provider_order_id));
   if(detail.ok===false)return reply({state:'pending',message:'Provider verification is unavailable. Do not submit again.'},202);
   const v=detail.data;
   if(v.id!==stored.provider_order_id||v.ident!==stored.provider_ident||v.network!==networkId||v.plan!==208||v.mobileNumber!==x.phone||v.planAmountKobo!==supplierKobo)
    return reply({state:'review',message:'Provider details do not exactly match this order. No refund was made.'},409);
   const settled=await auth.db.rpc('sayyeed_tosy_verify_and_settle',{r:x.ref,provider_id:v.id,ident:v.ident,network_id:v.network,plan_id:v.plan,phone:v.mobileNumber,amount_kobo:v.planAmountKobo,provider_status:v.status});
   if(settled.error)return reply({state:'review',message:'Provider matched, but settlement requires reconciliation.'},503);
   return reply({state:settled.data||'pending',verified:true});
  }
  if(stored.submission_started_at)return reply({state:'pending',message:'A submission was already started but its provider reference was not saved. No duplicate submission was sent.'},202);
  const started=await auth.db.rpc('sayyeed_tosy_start_submission',{r:x.ref});
  if(started.error||started.data!==true)return reply({state:'pending',message:'This order is already being processed. Do not retry.'},202);

  const submitted=await submitTosyData('MTN',x.phone,208,x.ported);
  const providerId=submitted.providerOrder?.id??submitted.providerId;
  if(!Number.isSafeInteger(providerId))return reply({state:'pending',providerErrorCode:submitted.errorCode||'missing_provider_identity',message:'TOSY did not return a usable transaction ID. The order remains reserved for manual reconciliation; no refund was made.'},202);
  const detail=await getTosyDataTransaction(Number(providerId));
  if(detail.ok===false)return reply({state:'pending',message:'TOSY returned a transaction ID, but detail verification is unavailable. No refund was made.'},202);
  const v=detail.data;
  if(v.id!==providerId||!v.ident||v.network!==networkId||v.plan!==208||v.mobileNumber!==x.phone||v.planAmountKobo!==supplierKobo)
   return reply({state:'review',message:'Provider detail did not match the reserved order. No refund was made.'},409);
  const attached=await auth.db.rpc('sayyeed_tosy_attach_provider',{r:x.ref,provider_id:v.id,ident:v.ident});
  if(attached.error||!['attached','existing'].includes(attached.data))return reply({state:'review',message:'Provider reference could not be safely attached. Do not submit again.'},503);
  const settled=await auth.db.rpc('sayyeed_tosy_verify_and_settle',{r:x.ref,provider_id:v.id,ident:v.ident,network_id:v.network,plan_id:v.plan,phone:v.mobileNumber,amount_kobo:v.planAmountKobo,provider_status:v.status});
  if(settled.error)return reply({state:'review',message:'Provider details matched, but settlement needs reconciliation.'},503);
  return reply({state:settled.data||'pending',verified:true});
 }catch{return reply({state:'unavailable',message:'TOSY pilot is unavailable. Check the same reference before retrying.'},503);}
}
