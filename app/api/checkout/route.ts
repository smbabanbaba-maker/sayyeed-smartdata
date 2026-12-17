import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';
import {admin} from '../../../lib/nomba';
import {GET as catalog} from '../catalog/route';
// Faiz's supplied API documents MTN=1, GLO=2, 9MOBILE=3 and ETISALAT=4.
 // Airtel is not documented; do not guess network IDs or use the redundant Etisalat entry.
const faizNetworks:Record<string,string>={MTN:'1',GLO:'2',T2:'3'};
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
 const dataKey=process.env.BILAL_API_KEY;
 const faizKey=process.env.VTU_API_KEY;
 const dataActive=!!dataKey&&process.env.VERCEL_ENV==='production'&&process.env.BILAL_CHECKOUT_ENABLED==='true';
 // Separate, off-by-default feature flag until Faiz transaction/requery and reconciliation are verified.
 const airtimeActive=!!faizKey&&process.env.VERCEL_ENV==='production'&&process.env.FAIZ_AIRTIME_CHECKOUT_ENABLED==='true';
 const active=x.service==='Airtime'?airtimeActive:x.service==='Data'?dataActive:false;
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
 const networkId=service==='Airtime'?(typeof network==='string'&&Object.hasOwn(faizNetworks,network)?faizNetworks[network]:undefined):['MTN','AIRTEL','GLO','T2'].indexOf(network)+1;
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
 if(!data){
 // No provider idempotency or refund/requery contract was supplied: reserve once and never retry a POST.
 const res=await fetch('https://faizsmartdata.com/api/topup/',{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+faizKey,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({network:networkId,amount,phone})});
 const result:unknown=await res.json();
 if(!res.ok||!result||typeof result!=='object'||!('status' in result)||result.status!=='success'||!('transaction_id' in result)||typeof result.transaction_id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(result.transaction_id))return reply('pending');
 // Keep an operator-only correlation reference; never log phone numbers, provider responses or secrets.
 console.info('faiz_airtime_confirmed',{ref,providerTransactionId:result.transaction_id});
 const done=await db.rpc('sayyeed_settle',{r:ref,outcome:'success'});
 return reply(done.error?'pending':done.data);
 }
 const res=await fetch('https://bilalsadasub.com/api/data',{method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),headers:{Authorization:'Token '+dataKey,'Content-Type':'application/json'},body:JSON.stringify({network:networkId,phone,'request-id':ref,bypass:false,data_plan:plan})});
 const result=await res.json();
 if(!res.ok||result['request-id']!==ref||!['success','fail'].includes(result.status))return reply('pending');
 const done=await db.rpc('sayyeed_settle',{r:ref,outcome:result.status==='success'?'success':'refunded'});
 return reply(done.error?'pending':done.data);
 }catch{return reply(attempted?'pending':'unavailable',attempted?200:503)}
}
