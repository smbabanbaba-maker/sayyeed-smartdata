import {admin} from '../../../../lib/nomba';
import {publicDataOffers} from '../../../../lib/data-store';
import {operator} from '../../../../lib/faiz-operator';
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
  return reply({operator:owner,offers:offers.map(o=>({...o,enabled:false})),available:offers.length>0,purchasable:false,provider:process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='integrate-mele-sandbox'?'mele-sandbox':'tosy',message:'Provider plans are displayed for reference only. Purchases remain disabled until provider verification and wallet reconciliation are complete.'});
 }catch{return reply({error:'Data unavailable'},503)}
}
