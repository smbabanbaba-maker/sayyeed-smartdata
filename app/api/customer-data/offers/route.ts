import {admin} from '../../../../lib/nomba';
import {publicDataOffers} from '../../../../lib/data-store';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\\S+)$/)?.[1];
 if(!token)return reply({error:'Sign in required'},401);
 try{
  const db=admin();
  const {data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email_confirmed_at)return reply({error:'Sign in with a verified email'},401);
  const offline=new URL(req.url).searchParams.get('mode')==='offline';
  const offers=await publicDataOffers(db,offline?undefined:undefined);
  return reply({offers:offers.map(o=>({...o,enabled:o.enabled===true})),available:offers.some(o=>o.enabled),purchasable:offers.some(o=>o.enabled),provider:'tosy'});
 }catch{return reply({error:'Data unavailable'},503)}
}
