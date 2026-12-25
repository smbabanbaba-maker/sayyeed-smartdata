import {admin} from '../../../../lib/nomba';
import {alrahuzDataOffers} from '../../../../lib/alrahuz-data';
import {publicDataOffers} from '../../../../lib/data-store';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 try{
  const params=new URL(req.url).searchParams,selection=params.get('selection'),mode=params.get('mode');
  if(mode!==null&&mode!=='offline')return reply({error:'Unknown data mode'},400);
  if(selection!==null&&selection!=='1'&&selection!=='2')return reply({error:'Unknown data selection'},400);
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if(!token)return reply({error:'Sign in required'},401);
  const db=admin(),{data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email_confirmed_at)return reply({error:'Sign in with a verified email'},401);
  // Temporary TOSY data test is restricted to the configured admin/operator account.
  if(!process.env.PAYSTACK_OPERATOR_USER_ID||user.id!==process.env.PAYSTACK_OPERATOR_USER_ID)return reply({offers:[]});
  return reply({offers:mode==='offline'?await alrahuzDataOffers(db,true):await publicDataOffers(db,selection==='1'||selection==='2'?selection:undefined)});
 }catch{return reply({error:'Data unavailable'},503)}
}
