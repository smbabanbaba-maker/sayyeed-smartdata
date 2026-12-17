import {admin} from '../../../../lib/nomba';
import {checkTosyConnection} from '../../../../lib/tosy';
export const dynamic='force-dynamic';
const reply=(v:object,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)return reply({error:'Sign in required'},401);
 try{
  const {data:{user},error}=await admin().auth.getUser(token);
  if(error||!user?.email_confirmed_at||!process.env.NOMBA_TEST_OPERATOR_USER_ID||user.id!==process.env.NOMBA_TEST_OPERATOR_USER_ID)return reply({error:'Operator only'},403);
  return reply({...await checkTosyConnection(),purchasesEnabled:false});
 }catch{return reply({error:'Connection check unavailable'},503)}
}
