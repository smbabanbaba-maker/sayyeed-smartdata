import {admin} from '../../../../lib/nomba';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function GET(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token||token.length>8192)return reply({error:'Sign in required'},401);
 try{
  const db=admin();const {data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email_confirmed_at)return reply({error:'Sign in required'},401);
  const result=await db.from('sayyeed_paystack_deposits').select('gross_kobo,created_at',{count:'exact'}).eq('user_id',user.id).eq('state','review').order('created_at',{ascending:false}).limit(5);
  if(result.error)return reply({error:'Deposit status unavailable'},503);
  return reply({count:result.count,items:result.data});
 }catch{return reply({error:'Deposit status unavailable'},503)}
}
