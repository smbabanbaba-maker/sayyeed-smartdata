import {admin} from '../../../lib/nomba';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 try{
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if(!token)return reply({items:[]},401);
  const db=admin(),{data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email_confirmed_at)return reply({items:[]},401);
  const r=await db.from('sayyeed_service_receipts').select('order_ref,service,details,created_at').eq('uid',user.id).order('created_at',{ascending:false}).limit(100);
  if(r.error)return reply({items:[]},503);
  return reply({items:r.data});
 }catch{return reply({items:[]},503)}
}