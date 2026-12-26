import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';
import {admin} from '../../../lib/nomba';
import {isTransactionPin} from '../../../lib/transaction-pin';
import {orderData} from '../../../lib/data-store';
import {readPricing,isOpen} from '../../../lib/pricing-policy';
export const maxDuration=30;
const reply=(state:string,code=200)=>Response.json({status:state},{status:code,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)return reply('signin',401);
 try{
  const db=admin();
  const {data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email||!user.email_confirmed_at)return reply('signin',401);
  const x=await req.json();
  if(x.action==='status'){
   const [pin,policy]=await Promise.all([
    db.from('sayyeed_pins').select('digest').eq('uid',user.id).maybeSingle(),
    readPricing(db).catch(()=>null)
   ]);
   if(pin.error||!policy)return reply('unavailable',503);
   // Keep the status gate identical to the purchase gate: the global Data
   // switch and the selected TOSY provider switch must both be open.
   const dataActive=x.service==='Data'&&x.customerData===true&&!!process.env.TOSY_API_KEY&&process.env.TOSY_DATA_DISABLED!=='true'&&isOpen(policy,'Data')&&isOpen(policy,'Data · Tosy');
   return Response.json({configured:pin.data?.digest.startsWith('v2:')===true,active:dataActive,pilot:dataActive},{headers:{'Cache-Control':'no-store'}});
  }
  if(x.action==='order-status'){
   if(typeof x.ref!=='string'||!/^[0-9a-f-]{36}$/i.test(x.ref))return reply('invalid',400);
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
   if(x.service!=='Data'||x.customerData!==true||x.acceptPilot!==true)return Response.json({status:'disabled',reason:'The data checkout authorization or customer-data consent is missing. No wallet reservation was made.',walletStatus:'not_debited',providerErrorCode:'checkout_gate_disabled'},{status:503,headers:{'Cache-Control':'no-store'}});
   const rawResult=await orderData(db,user.id,digest,x);const result=rawResult.split(':',1)[0];
   const code=result==='invalid'?400:result==='insufficient'?402:['disabled','service_disabled','catalog_unavailable','plan_not_found','plan_unverified','price_changed','purchase_limit','provider_balance_low','supabase_reservation_error'].includes(result)?503:200;
   if(result==='review'||result==='pending'){
    const [diagnostic,orderRow,debit,refund]=await Promise.all([
     db.from('sayyeed_data_orders').select('provider_http_status,provider_response_state,provider_error_code,provider_error_detail').eq('order_ref',x.ref).maybeSingle(),
     db.from('sayyeed_orders').select('state,cost').eq('ref',x.ref).eq('uid',user.id).maybeSingle(),
     db.from('sayyeed_wallet_entries').select('id').eq('reference','order:'+x.ref).eq('user_id',user.id).maybeSingle(),
     db.from('sayyeed_wallet_entries').select('id').eq('reference','refund:'+x.ref).eq('user_id',user.id).maybeSingle()
    ]);
    const ledgerReadable=!diagnostic.error&&!orderRow.error&&!debit.error&&!refund.error;
    const walletStatus=refund.data?'refunded':orderRow.data?.state==='success'?'debited':orderRow.data?.state==='pending'&&debit.data?'pending':ledgerReadable?'not_debited':'unknown';
    const reason=diagnostic.data?.provider_error_detail??(diagnostic.error?'The provider diagnostic record could not be read from Supabase.':'');
    return Response.json({status:result,reason,providerHttpStatus:diagnostic.data?.provider_http_status??null,providerState:diagnostic.data?.provider_response_state??'unknown',providerErrorCode:diagnostic.data?.provider_error_code??null,walletStatus},{status:code,headers:{'Cache-Control':'no-store'}});
   }
   if(result==='supabase_reservation_error'||result==='unavailable'){
    const orderRow=await db.from('sayyeed_orders').select('state').eq('ref',x.ref).eq('uid',user.id).maybeSingle();
    const debit=await db.from('sayyeed_wallet_entries').select('id').eq('reference','order:'+x.ref).eq('user_id',user.id).maybeSingle();
    const refund=await db.from('sayyeed_wallet_entries').select('id').eq('reference','refund:'+x.ref).eq('user_id',user.id).maybeSingle();
    const ledgerReadable=!orderRow.error&&!debit.error&&!refund.error;
    const walletStatus=refund.data?'refunded':orderRow.data?.state==='success'?'debited':orderRow.data?.state==='pending'&&debit.data?'pending':ledgerReadable?'not_debited':'unknown';
    return Response.json({status:result,reason:result==='supabase_reservation_error'?'Supabase wallet reservation failed: '+(rawResult.split(':').slice(1).join(':')||'No additional error details returned.'):'Supabase could not complete the wallet reservation. Check transaction history before retrying.',providerErrorCode:result==='supabase_reservation_error'?'supabase_wallet_reservation_error':'supabase_checkout_unavailable',walletStatus},{status:503,headers:{'Cache-Control':'no-store'}});
   }
   const details:Record<string,{reason:string;providerErrorCode:string}>={service_disabled:{reason:'Data service or TOSY sales are disabled in Admin pricing settings.',providerErrorCode:'data_service_disabled'},catalog_unavailable:{reason:'No verified TOSY data plans are currently available. Refresh the plan list or check the TOSY catalog configuration.',providerErrorCode:'tosy_catalog_unavailable'},plan_not_found:{reason:'The selected plan is no longer present in the verified TOSY catalog. Refresh plans before paying.',providerErrorCode:'tosy_plan_not_found'},plan_unverified:{reason:'This TOSY plan has not passed the product verification check and cannot be purchased.',providerErrorCode:'tosy_plan_unverified'},price_changed:{reason:'The selected TOSY plan price or network no longer matches the live quote. Refresh plans before paying.',providerErrorCode:'data_price_changed'},purchase_limit:{reason:'This data purchase exceeds the current checkout limit.',providerErrorCode:'data_purchase_limit'},provider_balance_low:{reason:'The available TOSY provider balance or configured checkout capacity is insufficient for this order.',providerErrorCode:'tosy_balance_insufficient'}};const detail=details[result];return detail?Response.json({status:result,...detail,walletStatus:'not_debited'},{status:code,headers:{'Cache-Control':'no-store'}}):reply(result,code);
  }
  return reply('invalid',400);
 }catch(error){const reason=error instanceof Error?error.message.replace(/[\\r\\n\\t]+/g,' ').slice(0,180):'Unexpected checkout server error';return Response.json({status:'unavailable',reason,providerErrorCode:'checkout_server_error',walletStatus:'unknown'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
