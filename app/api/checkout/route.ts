import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';
import {admin} from '../../../lib/nomba';
import {isTransactionPin} from '../../../lib/transaction-pin';
import {orderData} from '../../../lib/data-store';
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
   const pin=await db.from('sayyeed_pins').select('digest').eq('uid',user.id).maybeSingle();
   if(pin.error)return reply('unavailable',503);
   const dataActive=x.service==='Data'&&x.customerData===true&&!!process.env.TOSY_API_KEY&&process.env.TOSY_DATA_DISABLED!=='true';
   return Response.json({configured:pin.data?.digest.startsWith('v2:')===true,active:dataActive,pilot:false},{headers:{'Cache-Control':'no-store'}});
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
   if(x.service!=='Data'||x.customerData!==true||x.acceptPilot!==true)return reply('disabled',503);
   const result=await orderData(db,user.id,digest,x);
   const code=result==='invalid'?400:result==='insufficient'?402:result==='disabled'?503:200;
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
   if(result==='unavailable'){
    const orderRow=await db.from('sayyeed_orders').select('state').eq('ref',x.ref).eq('uid',user.id).maybeSingle();
    const debit=await db.from('sayyeed_wallet_entries').select('id').eq('reference','order:'+x.ref).eq('user_id',user.id).maybeSingle();
    const refund=await db.from('sayyeed_wallet_entries').select('id').eq('reference','refund:'+x.ref).eq('user_id',user.id).maybeSingle();
    const ledgerReadable=!orderRow.error&&!debit.error&&!refund.error;
    const walletStatus=refund.data?'refunded':orderRow.data?.state==='success'?'debited':orderRow.data?.state==='pending'&&debit.data?'pending':ledgerReadable?'not_debited':'unknown';
    return Response.json({status:result,reason:'Supabase could not complete the wallet reservation. No provider purchase was sent unless the order already exists; check transaction history before retrying.',providerErrorCode:'supabase_wallet_reservation_error',walletStatus},{status:503,headers:{'Cache-Control':'no-store'}});
   }
   return reply(result,code);
  }
  return reply('invalid',400);
 }catch{return reply('unavailable',503)}
}
