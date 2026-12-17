import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';
import {admin} from '../../../lib/nomba';
import {providerFor,serviceIds} from '../../../lib/service-providers';
const reply=(status:string,code=200)=>Response.json({status},{status:code,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)return reply('signin',401);
 try{
 const db=admin();
 const {data:{user}}=await db.auth.getUser(token);
 if(!user?.email||!user.email_confirmed_at)return reply('signin',401);
 const x=await req.json();
 // The selected Tosy purchase contract has not been verified. Do not use
 // the previous Bilal data or Faiz airtime handlers, even if old flags are set.
 const serviceId=typeof x.service==='string'&&Object.hasOwn(serviceIds,x.service)?serviceIds[x.service]:undefined;
 const provider=serviceId?providerFor(serviceId):undefined;
 const active=false;
 if(x.action==='status'){
 const pin=await db.from('sayyeed_pins').select('uid').eq('uid',user.id).maybeSingle();
 if(pin.error)return reply('unavailable',503);
 return Response.json({configured:!!pin.data,active,provider});
 }
 if(typeof x.pin!=='string'||!/^\d{6}$/.test(x.pin))return reply('invalid',400);
 const digest=createHmac('sha256',(process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY)!).update('sayyeed-pin-v1:'+user.id+':'+x.pin).digest('hex');
 if(x.action==='setup'){
 if(typeof x.password!=='string'||!x.password)return reply('password',400);
 const auth=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,{auth:{persistSession:false,autoRefreshToken:false}});
 const login=await auth.auth.signInWithPassword({email:user.email,password:x.password});
 if(login.error||login.data.user?.id!==user.id)return reply('password',403);
 await auth.auth.signOut({scope:'local'});
 const saved=await db.from('sayyeed_pins').upsert({uid:user.id,digest,attempts:0,locked_until:null});
 return saved.error?reply('unavailable',503):reply('saved');
 }
 // No transaction may reserve or debit user funds before the chosen provider is verified.
 return reply('disabled',403);
 }catch{return reply('unavailable',503)}
}
