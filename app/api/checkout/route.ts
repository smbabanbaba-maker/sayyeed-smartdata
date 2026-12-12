import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';
import {admin} from '../../../lib/nomba';
import {GET as catalog} from '../catalog/route';
const reply=(status:string,code=200)=>Response.json({status},{status:code,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)return reply('signin',401);
 let attempted=false;
 try{
 const db=admin();
 const {data:{user}}=await db.auth.getUser(token);
 if(!user?.email||!user.email_confirmed_at)return reply('signin',401);
 const x=await req.json();
 const key=process.env.BILAL_API_KEY;
 const active=!!key&&process.env.VERCEL_ENV==='production'&&process.env.BILAL_CHECKOUT_ENABLED==='true';
 if(x.action==='status'){
 const pin=await db.from('sayyeed_pins').select('uid').eq('uid',user.id).maybeSingle();
 if(pin.error)return reply('unavailable',503);
 return Response.json({configured:!!pin.data,active});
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
 if(!active||x.action!=='purchase')return reply('disabled',403);
 const {network,phone,service,amount,ref,plan}=x;
 const networkId=['MTN','AIRTEL','GLO','T2'].indexOf(network)+1;
 if(!networkId||!['Data','Airtime'].includes(service)||typeof phone!=='string'||!/^0[789]\d{9}$/.test(phone)||!Number.isSafeInteger(amount)||amount<1||amount>50000||typeof ref!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(ref))return reply('invalid',400);
 const data=service==='Data';
 if(data){
 const prices=await catalog(new Request('https://local.invalid/?service=data&network='+network));
 const list=(await prices.json()).plans;
 if(!Number.isSafeInteger(plan)||!list?.some((v:{id:number;price:number})=>v.id===plan&&v.price===amount))return reply('price',409);
 }else if(amount<50)return reply('invalid',400);
 const hold=await db.rpc('sayyeed_reserve',{u:user.id,r:ref,d:digest,s:service,p:phone,n:network,b:data?plan:null,k:amount*100});
 if(hold.error)return reply('unavailable',503);
 if(hold.data!=='reserved')return reply(hold.data);
 attempted=true;
 const res=await fetch('https://bilalsadasub.com/api/'+(data?'data':'topup'),{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Token '+key,'Content-Type':'application/json'},body:JSON.stringify({network:networkId,phone,'request-id':ref,bypass:false,...(data?{data_plan:plan}:{amount,plan_type:'VTU'})})});
 const result=await res.json();
 if(!res.ok||result['request-id']!==ref||!['success','fail'].includes(result.status))return reply('pending');
 const done=await db.rpc('sayyeed_settle',{r:ref,outcome:result.status==='success'?'success':'refunded'});
 return reply(done.error?'pending':done.data);
 }catch{return reply(attempted?'pending':'unavailable',attempted?200:503)}
}
