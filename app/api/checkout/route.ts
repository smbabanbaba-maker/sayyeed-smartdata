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
   const dataActive=x.service==='Data'&&x.customerData===true&&!!process.env.ALRAHUZ_API_TOKEN&&process.env.ALRAHUZ_DATA_CHECKOUT_DISABLED!=='true'&&isOpen(policy,'Data')&&isOpen(policy,'Data · Alrahuz');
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
   if(x.service!=='Data'||x.customerData!==true||x.acceptPilot!==true)return Response.json({status:'disabled',reason:'Data checkout authorization or customer-data consent is missing. No wallet reservation was made.',walletStatus:'not_debited',providerErrorCode:'checkout_gate_disabled'},{status:503,headers:{'Cache-Control':'no-store'}});
   const rawResult=await orderData(db,user.id,digest,x);
   const result=rawResult.split(':',1)[0];
   const code=result==='invalid'?400:result==='insufficient'?402:['disabled','price','unavailable','duplicate','pending_network','pending_unconfirmed','review_rejected'].includes(result)?503:200;
   if(result==='refunded'){
    const [diagnostic,orderRow,refund]=await Promise.all([
     db.from('sayyeed_alrahuz_orders').select('provider_http_status,provider_error').eq('order_ref',x.ref).maybeSingle(),
     db.from('sayyeed_orders').select('state').eq('ref',x.ref).eq('uid',user.id).maybeSingle(),
     db.from('sayyeed_wallet_entries').select('id').eq('reference','refund:'+x.ref).eq('user_id',user.id).maybeSingle()
    ]);
    if(diagnostic.error||orderRow.error||refund.error)return Response.json({status:'unavailable',reason:'Refund was processed but its receipt could not be read. Refresh transaction history.',walletStatus:'unknown'},{status:503,headers:{'Cache-Control':'no-store'}});
    return Response.json({status:'refunded',reason:diagnostic.data?.provider_error||'ALRAHUZ rejected the purchase (HTTP 400).',providerErrorCode:'alrahuz_purchase_rejected',providerHttpStatus:diagnostic.data?.provider_http_status||400,walletStatus:refund.data&&orderRow.data?.state==='refunded'?'refunded':'unknown'},{headers:{'Cache-Control':'no-store'}});
   }
   if(['pending_network','pending_unconfirmed','review_rejected','review','pending'].includes(result)){
    const [diagnostic,orderRow,debit,refund]=await Promise.all([
     db.from('sayyeed_alrahuz_orders').select('reported_state,vendor_reference').eq('order_ref',x.ref).maybeSingle(),
     db.from('sayyeed_orders').select('state,cost').eq('ref',x.ref).eq('uid',user.id).maybeSingle(),
     db.from('sayyeed_wallet_entries').select('id').eq('reference','order:'+x.ref).eq('user_id',user.id).maybeSingle(),
     db.from('sayyeed_wallet_entries').select('id').eq('reference','refund:'+x.ref).eq('user_id',user.id).maybeSingle()
    ]);
    const ledgerReadable=!diagnostic.error&&!orderRow.error&&!debit.error&&!refund.error;
    const walletStatus=refund.data?'refunded':orderRow.data?.state==='success'?'debited':orderRow.data?.state==='pending'&&debit.data?'pending':ledgerReadable?'not_debited':'unknown';
    return Response.json({status:result,reason:'The provider response is not yet confirmed. Check transaction history before retrying.',providerState:diagnostic.data?.reported_state??'unknown',walletStatus},{status:503,headers:{'Cache-Control':'no-store'}});
   }
   if(result==='unavailable'){
    const [orderRow,debit,refund]=await Promise.all([
     db.from('sayyeed_orders').select('state').eq('ref',x.ref).eq('uid',user.id).maybeSingle(),
     db.from('sayyeed_wallet_entries').select('id').eq('reference','order:'+x.ref).eq('user_id',user.id).maybeSingle(),
     db.from('sayyeed_wallet_entries').select('id').eq('reference','refund:'+x.ref).eq('user_id',user.id).maybeSingle()
    ]);
    const walletStatus=refund.data?'refunded':orderRow.data?.state==='success'?'debited':orderRow.data?.state==='pending'&&debit.data?'pending':!orderRow.error&&!debit.error&&!refund.error?'not_debited':'unknown';
    return Response.json({status:'unavailable',reason:'The data service could not confirm this request. Check transaction history before retrying.',walletStatus},{status:503,headers:{'Cache-Control':'no-store'}});
   }
   const details:Record<string,{reason:string;providerErrorCode:string}>={
    disabled:{reason:'Data service is currently unavailable. No new purchase was completed.',providerErrorCode:'data_service_disabled'},
    price:{reason:'The selected plan price or network has changed. Refresh the plans before paying.',providerErrorCode:'data_price_changed'},
    duplicate:{reason:'This transaction reference has already been used. Check transaction history.',providerErrorCode:'duplicate_transaction'},
    insufficient:{reason:'Your wallet balance is insufficient for this plan.',providerErrorCode:'insufficient_wallet_balance'}
   };
   const detail=details[result];return detail?Response.json({status:result,...detail,walletStatus:'not_debited'},{status:code,headers:{'Cache-Control':'no-store'}}):reply(result,code);
  }
  return reply('invalid',400);
 }catch{return Response.json({status:'unavailable',reason:'Unexpected checkout server error',providerErrorCode:'checkout_server_error',walletStatus:'unknown'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
