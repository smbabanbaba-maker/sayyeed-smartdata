import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';
import {admin} from '../../../lib/nomba';
import {isTransactionPin} from '../../../lib/transaction-pin';
export const maxDuration=10;
const reply=(status:string,code=200)=>Response.json({status},{status,headers:{'Cache-Control':'no-store'}});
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
   return Response.json({configured:pin.data?.digest.startsWith('v2:')===true,active:false,pilot:false},{headers:{'Cache-Control':'no-store'}});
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
  // All legacy data/service provider integrations have been disconnected.
  // No wallet debit or provider request is allowed until a new provider is configured.
  if(x.action==='purchase')return reply('disabled',503);
  return reply('invalid',400);
 }catch{return reply('unavailable',503)}
}
