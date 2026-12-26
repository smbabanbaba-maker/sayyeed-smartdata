import {admin} from '../../../../lib/nomba';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\\S+)$/)?.[1];
 if(!token)return reply({error:'Sign in required'},401);
 try{
  const {data:{user},error}=await admin().auth.getUser(token);
  if(error||!user?.email_confirmed_at)return reply({error:'Sign in with a verified email'},401);
  return reply({offers:[],available:false,purchasable:false,message:'Data provider setup is being rebuilt.'});
 }catch{return reply({error:'Data unavailable'},503)}
}
