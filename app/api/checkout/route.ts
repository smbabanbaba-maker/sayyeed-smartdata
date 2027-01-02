import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';
import {admin} from '../../../lib/nomba';
import {isTransactionPin} from '../../../lib/transaction-pin';
export const maxDuration=30;
const reply=(status:string,code=200)=>Response.json({status},{status:code,headers:{'Cache-Control':'no-store'}});
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function POST(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)return reply('signin',401);
 try{
  const db=admin();
  const {data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email||!user.email_confirmed_at)return reply('signin',401);
  const x=await req.json();
  if(x.action==='status'){
   const pin=await db.from('sayyeed_pins').select('digest').eq('uid',user.id).maybeSingle();
   if(pin.error)return reply('unavailable',503);
   if(x.customerData===true){
    const [{readPricing,isOpen}, {checkGongozUser}]=await Promise.all([import('../../../lib/pricing-policy'),import('../../../lib/gongoz')]);
    const [policy,provider,pending]=await Promise.all([readPricing(db),checkGongozUser(),db.from('sayyeed_gongoz_orders').select('order_ref').is('checked_at',null).limit(1)]);
    const active=process.env.GONGOZ_ADMIN_PILOT_ENABLED==='true'&&provider.authenticated&&isOpen(policy,'Data')&&!pending.error&&!pending.data?.length;
    return Response.json({configured:pin.data?.digest.startsWith('v2:')===true,active,pilot:false,provider:'gongoz',status:active?'ready':pending.error?'unavailable':!provider.authenticated?'catalog_unavailable':!isOpen(policy,'Data')?'service_disabled':'pending'},{headers:{'Cache-Control':'no-store'}});
   }
   return Response.json({configured:pin.data?.digest.startsWith('v2:')===true,active:false,pilot:false,provider:'none'},{headers:{'Cache-Control':'no-store'}});
  }
  if(x.action==='order-status'){
   if(!uuid(x.ref))return reply('invalid',400);
   const [orderRow,debit,refund]=await Promise.all([
    db.from('sayyeed_orders').select('state').eq('ref',x.ref).eq('uid',user.id).maybeSingle(),
    db.from('sayyeed_wallet_entries').select('id').eq('reference','order:'+x.ref).eq('user_id',user.id).maybeSingle(),
    db.from('sayyeed_wallet_entries').select('id').eq('reference','refund:'+x.ref).eq('user_id',user.id).maybeSingle()
   ]);
   if(orderRow.error||debit.error||refund.error)return Response.json({status:'unavailable',walletStatus:'unknown'},{status:503,headers:{'Cache-Control':'no-store'}});
   if(!orderRow.data)return reply('not_found',404);
   const state=refund.data||orderRow.data.state==='refunded'?'refunded':orderRow.data.state==='success'?'success':orderRow.data.state==='pending'?'pending':'review';
   const walletStatus=refund.data||state==='refunded'?'refunded':state==='success'?'debited':state==='pending'&&debit.data?'pending':!debit.data?'not_debited':'unknown';
   return Response.json({status:state,walletStatus},{headers:{'Cache-Control':'no-store'}});
  }
  if(!isTransactionPin(x.pin))return reply('invalid',400);
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  if(!secret)return reply('unavailable',503);
  const digest='v2:'+createHmac('sha256',secret).update('sayyeed-pin-v2:'+user.id+':'+x.pin).digest('hex');
  if(x.action==='setup'){
   if(typeof x.password!=='string'||!x.password)return reply('password',400);
   const auth=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,{auth:{persistSession:false,autoRefreshToken:false}});
   const login=await auth.auth.signInWithPassword({email:user.email,password:x.password});
   if(login.error||login.data.user?.id!==user.id)return reply('password',403);
   await auth.auth.signOut({scope:'local'});
   const saved=await db.from('sayyeed_pins').upsert({uid:user.id,digest,attempts:0,locked_until:null});
   return saved.error?reply('unavailable',503):reply('saved');
  }
  if(x.action==='purchase'){
   if(x.customerData===true){
    const {readPricing,dataMarkup,priceKobo,isOpen}=await import('../../../lib/pricing-policy');
    const {gongozDataPlans,gongozNetworkIds}=await import('../../../lib/gongoz-catalog');
    const {checkGongozUser,submitGongozData,getGongozDataTransaction}=await import('../../../lib/gongoz');
    if(process.env.GONGOZ_ADMIN_PILOT_ENABLED!=='true')return Response.json({status:'disabled',walletStatus:'not_debited',reason:'GONGOZ checkout is not enabled.'},{status:503,headers:{'Cache-Control':'no-store'}});
    if(typeof x.ref!=='string'||!uuid(x.ref)||typeof x.phone!=='string'||!/^0[789][0-9]{9}$/.test(x.phone)||typeof x.network!=='string'||typeof x.sku!=='string'||typeof x.amount!=='number'||typeof x.ported!=='boolean')
     return Response.json({status:'invalid',walletStatus:'not_debited'},{status:400,headers:{'Cache-Control':'no-store'}});
    const planMatch=/^gongoz-(\\d+)$/.exec(x.sku);const planId=planMatch?Number(planMatch[1]):NaN;
    const plan=gongozDataPlans.find(p=>p.id===planId&&p.network===x.network);
    if(!plan)return Response.json({status:'plan_not_found',walletStatus:'not_debited'},{status:409,headers:{'Cache-Control':'no-store'}});
    const policy=await readPricing(db);
    if(!isOpen(policy,'Data'))return Response.json({status:'service_disabled',walletStatus:'not_debited'},{status:409,headers:{'Cache-Control':'no-store'}});
    const supplierKobo=plan.cost*100,retailKobo=priceKobo(supplierKobo,dataMarkup(policy,'alrahuz'));
    if(Math.round(x.amount*100)!==retailKobo)return Response.json({status:'price_changed',walletStatus:'not_debited'},{status:409,headers:{'Cache-Control':'no-store'}});
    const provider=await checkGongozUser();
    if(!provider.authenticated)return Response.json({status:'catalog_unavailable',walletStatus:'not_debited',reason:'GONGOZ authentication could not be confirmed.'},{status:503,headers:{'Cache-Control':'no-store'}});
    const reserve=await db.rpc('sayyeed_gongoz_reserve',{u:user.id,r:x.ref,d:digest,p:x.phone,n:plan.network,b:plan.id,k:retailKobo,c:supplierKobo});
    if(reserve.error)return Response.json({status:'supabase_reservation_error',walletStatus:'unknown'},{status:503,headers:{'Cache-Control':'no-store'}});
    if(reserve.data!=='reserved')return Response.json({status:reserve.data||'unavailable',walletStatus:reserve.data==='insufficient'?'not_debited':'unknown'},{status:409,headers:{'Cache-Control':'no-store'}});
    const started=await db.rpc('sayyeed_gongoz_start_submission',{r:x.ref});
    if(started.error||started.data!==true)return Response.json({status:'pending',walletStatus:'pending',reason:'Order reserved; submission state requires reconciliation. Do not retry.'},{status:202,headers:{'Cache-Control':'no-store'}});
    let submitted;
    try{submitted=await submitGongozData({network:gongozNetworkIds[plan.network as keyof typeof gongozNetworkIds],phone:x.phone,planId:plan.id,ported:x.ported});}
    catch{return Response.json({status:'pending_network',walletStatus:'pending',reason:'GONGOZ response was not confirmed. Check this order in history; do not retry.'},{status:202,headers:{'Cache-Control':'no-store'}});}
    if(!submitted.transaction)return Response.json({status:'pending_unconfirmed',walletStatus:'pending',reason:'GONGOZ did not return a transaction reference. Order remains pending for reconciliation; do not retry.'},{status:202,headers:{'Cache-Control':'no-store'}});
    const tx=submitted.transaction;
    if(tx.network!==gongozNetworkIds[plan.network as keyof typeof gongozNetworkIds]||tx.plan!==plan.id||tx.mobileNumber!==x.phone||tx.planAmountKobo!==supplierKobo||!tx.ident)
     return Response.json({status:'review',walletStatus:'pending',reason:'GONGOZ transaction details did not match the reserved order. Admin review is required.'},{status:202,headers:{'Cache-Control':'no-store'}});
    const attached=await db.rpc('sayyeed_gongoz_attach_provider',{r:x.ref,provider_id:tx.id,ident:tx.ident});
    if(attached.error||!['attached','existing'].includes(attached.data))return Response.json({status:'review',walletStatus:'pending',reason:'Provider reference could not be safely attached. Do not retry.'},{status:202,headers:{'Cache-Control':'no-store'}});
    const detail=await getGongozDataTransaction(tx.id);
    if(detail.id!==tx.id||detail.ident!==tx.ident||detail.network!==tx.network||detail.plan!==tx.plan||detail.mobileNumber!==tx.mobileNumber||detail.planAmountKobo!==tx.planAmountKobo)
     return Response.json({status:'review',walletStatus:'pending',reason:'GONGOZ detail lookup did not match. Admin reconciliation is required.'},{status:202,headers:{'Cache-Control':'no-store'}});
    const settled=await db.rpc('sayyeed_gongoz_verify_and_settle',{r:x.ref,provider_id:detail.id,ident:detail.ident,network_id:detail.network,plan_id:detail.plan,phone:detail.mobileNumber,amount_kobo:detail.planAmountKobo,provider_status:detail.status});
    if(settled.error)return Response.json({status:'review',walletStatus:'pending',reason:'Provider matched; settlement requires reconciliation.'},{status:202,headers:{'Cache-Control':'no-store'}});
    const status=settled.data==='success'?'success':settled.data==='refunded'?'refunded':'pending';
    return Response.json({status,walletStatus:status==='success'?'debited':status==='refunded'?'refunded':'pending',provider:'gongoz'},{headers:{'Cache-Control':'no-store'}});
   }
   return Response.json({status:'disabled',provider:'none',reason:'Other data purchase routes are disabled. Use the GONGOZ data catalogue.',walletStatus:'not_debited'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
  return reply('invalid',400);
 }catch{return Response.json({status:'unavailable',reason:'Unexpected checkout server error',provider:'mele',walletStatus:'unknown',providerErrorCode:'checkout_server_error'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
