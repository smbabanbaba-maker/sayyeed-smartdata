import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';
import {admin} from '../../../lib/nomba';
import {isTransactionPin} from '../../../lib/transaction-pin';
export const maxDuration=30;
const reply=(status:string,code=200)=>Response.json({status},{status:code,headers:{'Cache-Control':'no-store'}});
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function POST(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\\S+)$/)?.[1];
 if(!token)return reply('signin',401);
 try{
  const db=admin();
  const {data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email||!user.email_confirmed_at)return reply('signin',401);
  const x=await req.json();
  if(x.action==='status'){
   const pin=await db.from('sayyeed_pins').select('digest').eq('uid',user.id).maybeSingle();
   if(pin.error)return reply('unavailable',503);
   return Response.json({configured:pin.data?.digest.startsWith('v2:')===true,active:false,pilot:false,provider:'tosy'},{headers:{'Cache-Control':'no-store'}});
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
   // Fail closed: a TOSY request is not charged until live plan validation,
   // an atomic reservation and a documented, exact provider verification flow exist.
   return Response.json({status:'disabled',provider:'tosy',reason:'TOSY checkout is not yet verified. No provider request or wallet mutation was made.',walletStatus:'not_debited',providerErrorCode:'tosy_checkout_not_ready'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
  return reply('invalid',400);
 }catch{return Response.json({status:'unavailable',reason:'Unexpected checkout server error',provider:'tosy',walletStatus:'unknown',providerErrorCode:'checkout_server_error'},{status:503,headers:{'Cache-Control':'no-store'}})}
}
