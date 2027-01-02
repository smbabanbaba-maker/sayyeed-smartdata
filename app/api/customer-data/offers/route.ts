import {admin} from '../../../../lib/nomba';
import {publicDataOffers} from '../../../../lib/data-store';
import {operator} from '../../../../lib/faiz-operator';
import {dataMarkup,priceKobo} from '../../../../lib/pricing-policy';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)return reply({error:'Sign in required'},401);
 try{
  const db=admin();
  const {data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email_confirmed_at)return reply({error:'Sign in with a verified email'},401);
  const offers=await publicDataOffers(db,undefined,new URL(req.url).searchParams.get('mode')==='offline');
  const owner=!!(await operator(req));
  const [policy,provider,pending]=await Promise.all([
   (await import('../../../../lib/pricing-policy')).readPricing(db),
   (await import('../../../../lib/gongoz')).checkGongozUser(),
   db.from('sayyeed_gongoz_orders').select('order_ref').is('checked_at',null).limit(1)
  ]);
  if(pending.error)return reply({error:'Data availability could not be checked'},503);
  const ready=process.env.GONGOZ_ADMIN_PILOT_ENABLED==='true'&&provider.authenticated&&(await import('../../../../lib/pricing-policy')).isOpen(policy,'Data')&&!pending.data?.length;
  const enabled=ready;
  const priced=offers.map(o=>({...o,price:priceKobo(Math.round(o.price*100),dataMarkup(policy,'alrahuz'))/100,enabled}));
  return reply({operator:owner,offers:priced,available:priced.length>0,purchasable:enabled,provider:'gongoz',message:enabled?'GONGOZ checkout is available. Provider confirmation is required for every purchase.':'GONGOZ checkout is temporarily unavailable while provider readiness or pending orders are checked.'});
 }catch{return reply({error:'Data unavailable'},503)}
}
