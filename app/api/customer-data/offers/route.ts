import {admin} from '../../../../lib/nomba';
import {publicDataOffers} from '../../../../lib/data-store';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 try{
  const selection=new URL(req.url).searchParams.get('selection');
  if(selection!==null&&selection!=='1'&&selection!=='2')return reply({error:'Unknown data selection'},400);
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if(!token)return reply({error:'Sign in required'},401);
  const db=admin(),{data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email_confirmed_at)return reply({error:'Sign in with a verified email'},401);
  return reply({offers:await publicDataOffers(db,selection==='1'||selection==='2'?selection:undefined)});
 }catch{return reply({error:'Data unavailable'},503)}
}
