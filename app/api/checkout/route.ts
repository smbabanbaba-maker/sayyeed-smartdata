import {readPricing,isOpen,pricingTitle} from '../../../lib/pricing-policy';
import {createClient} from '@supabase/supabase-js';
import {createHmac} from 'node:crypto';
import {admin} from '../../../lib/nomba';
import {isTransactionPin} from '../../../lib/transaction-pin';
import {providerFor,serviceIds} from '../../../lib/service-providers';
import {tosyPilotAllowed,submitTosyPilot,TOSY_PILOT_PLAN_ID,TOSY_PILOT_RETAIL} from '../../../lib/tosy';
import {isSak,sakAllowed,sakQuote,submitSak,validSakAccount} from '../../../lib/bilal-sak';
import {fixedService,fixedReady,orderFixed} from '../../../lib/alrahuz-fixed';
import {airtimeReady,orderAirtime} from '../../../lib/alrahuz-airtime';
import {alrahuzReady,orderAlrahuz} from '../../../lib/alrahuz-checkout';
import {dataStoreAvailable,orderData} from '../../../lib/data-store';
export const maxDuration=45;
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
 const sak=isSak(serviceId)&&provider==='bilal'&&sakAllowed(user.id);
 const customer=serviceId==='data'&&x.customerData===true;
 // TOSY customer-data testing is admin/operator-only until delivery and reconciliation pass.
 if(customer&&(!process.env.PAYSTACK_OPERATOR_USER_ID||user.id!==process.env.PAYSTACK_OPERATOR_USER_ID))return reply('disabled',403);
 const airtime=serviceId==='airtime'&&x.alrahuz===true;
 const alrahuz=provider==='alrahuz'&&x.alrahuz===true;
 const fixed=fixedService(serviceId)&&x.alrahuz===true;
 const title=serviceId?pricingTitle[serviceId]:undefined;
 const policyOpen=title?isOpen(await readPricing(db),title):true;
 const active=policyOpen&&(fixed?(x.action==='status'?await fixedReady(db,serviceId!,x):true):airtime?(x.action==='status'?await airtimeReady(db,x):true):alrahuz?(x.action==='status'?await alrahuzReady(db,serviceId!,x):true):customer?(x.action==='status'&&typeof x.sku==='string'&&x.sku.startsWith('ar-')?await dataStoreAvailable(db,x):false):(serviceId==='data'&&tosyPilotAllowed(user.id))||sak);
 if(x.action==='status'){
 const pin=await db.from('sayyeed_pins').select('digest').eq('uid',user.id).maybeSingle();
 if(pin.error)return reply('unavailable',503);
 return Response.json({configured:pin.data?.digest.startsWith('v2:')===true,active,pilot:active&&!sak&&!customer});
 }
 if(!isTransactionPin(x.pin))return reply('invalid',400);
 const digest='v2:'+createHmac('sha256',(process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY)!).update('sayyeed-pin-v2:'+user.id+':'+x.pin).digest('hex');
 if(x.action==='setup'){
 if(typeof x.password!=='string'||!x.password)return reply('password',400);
 const auth=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!,{auth:{persistSession:false,autoRefreshToken:false}});
 const login=await auth.auth.signInWithPassword({email:user.email,password:x.password});
 if(login.error||login.data.user?.id!==user.id)return reply('password',403);
 await auth.auth.signOut({scope:'local'});
 const saved=await db.from('sayyeed_pins').upsert({uid:user.id,digest,attempts:0,locked_until:null});
 return saved.error?reply('unavailable',503):reply('saved');
 }
 if(!policyOpen||(!active&&!customer)||x.action!=='purchase')return reply('disabled',403);
 const configured=await db.from('sayyeed_pins').select('digest').eq('uid',user.id).maybeSingle();
 if(configured.error)return reply('unavailable',503);
 if(!configured.data?.digest.startsWith('v2:'))return reply('setup',409);
 if(customer)return reply(await orderData(db,user.id,digest,x));
 if(fixed)return reply(await orderFixed(db,user.id,digest,serviceId!,x));
 if(airtime)return reply(await orderAirtime(db,user.id,digest,x));
 if(alrahuz)return reply(await orderAlrahuz(db,user.id,digest,serviceId!,x));
 if(sak&&isSak(serviceId)){
  if(x.acceptPilot!==true||!validSakAccount(serviceId,x.phone,x.accountType)||typeof x.ref!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.ref)||!Number.isSafeInteger(x.plan)||x.network!==x.service)return reply('invalid',400);
  const quote=await sakQuote(serviceId,x.plan);
  if(!quote||quote.price!==x.amount)return reply('price',409);
  // Initial operator-only live order, capped to limit exposure until a real receipt is verified.
  if(quote.price>5000)return reply('disabled',403);
  const hold=await db.rpc('sayyeed_reserve',{u:user.id,r:x.ref,d:digest,s:x.service,p:x.phone,n:x.network,b:quote.planId,k:quote.price*100});
  if(hold.error)return reply('unavailable',503);
  if(hold.data!=='reserved')return reply(hold.data==='conflict'?'duplicate':hold.data);
  try{
   const result=await submitSak(serviceId,quote.planId,x.phone,x.accountType,x.ref);
   if(result.transid){
    const stored=await db.rpc('sayyeed_bilal_record',{r:x.ref,t:result.transid,confirmed:result.confirmed});
    if(!stored.error&&stored.data==='success')return reply('success');
   }
  }catch{/* leave pending; never resubmit automatically */}
  return reply('pending');
 }
 if(x.pilot!==true||x.acceptPilot!==true||x.network!=='MTN'||x.plan!==TOSY_PILOT_PLAN_ID||x.amount!==TOSY_PILOT_RETAIL||typeof x.phone!=='string'||!/^0[789]\d{9}$/.test(x.phone)||typeof x.ported!=='boolean')return reply('invalid',400);
 // Stable per-operator order ID ensures exactly one provider submission even across sessions.
 // The existing reserve RPC protects balances and concurrent purchases.
 const h=createHmac('sha256',(process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY)!).update('tosy-operator-pilot-v1:'+user.id).digest('hex');
 const ref=h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);
 const hold=await db.rpc('sayyeed_reserve',{u:user.id,r:ref,d:digest,s:'Data',p:x.phone,n:'MTN',b:TOSY_PILOT_PLAN_ID,k:TOSY_PILOT_RETAIL*100});
 if(hold.error)return reply('unavailable',503);
 if(hold.data!=='reserved')return reply(hold.data==='conflict'?'duplicate':hold.data);
 // Pilot only: no automatic settlement until the actual provider response contract is verified.
 // Never repeat a provider submission after a timeout or unclear response.
 try{
  const result=await submitTosyPilot(x.phone,x.ported);
  console.info('tosy_pilot_receipt',{ref,http:result.http,providerId:result.providerId,reportedState:result.reportedState});
 }catch{console.info('tosy_pilot_receipt',{ref,reportedState:'unknown'})}
 return reply('pending');
 }catch(error){
  // Record only a bounded diagnostic for production debugging; never log PINs,
  // authorization headers, request bodies, or provider credentials.
  const e=error as {name?:unknown;message?:unknown;code?:unknown};
  console.error('checkout_route_error',{action:typeof x?.action==='string'?x.action:'unknown',service:typeof x?.service==='string'?x.service:'unknown',customerData:x?.customerData===true,skuPrefix:typeof x?.sku==='string'?x.sku.slice(0,3):'none',name:typeof e?.name==='string'?e.name.slice(0,80):'Error',code:typeof e?.code==='string'?e.code.slice(0,80):undefined,message:typeof e?.message==='string'?e.message.slice(0,240):'unknown'});
  return reply('unavailable',503);
 }
}
