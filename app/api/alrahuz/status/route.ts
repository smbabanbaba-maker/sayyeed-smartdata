import {admin} from '../../../../lib/nomba';
export const dynamic='force-dynamic';
export const maxDuration=20;
const reply=(v:object,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store'}});
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export async function GET(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)return reply({error:'Sign in required'},401);
 try{
  const {data:{user},error}=await admin().auth.getUser(token);
  if(error||!user?.email_confirmed_at||!process.env.NOMBA_TEST_OPERATOR_USER_ID||user.id!==process.env.NOMBA_TEST_OPERATOR_USER_ID)return reply({error:'Operator only'},403);
  const key=process.env.ALRAHUZ_API_KEY;
  if(!key||/\s/.test(key))return reply({configured:false,authenticated:false,purchasesEnabled:false});
  const r=await fetch('https://www.alrahuzdata.com.ng/api/v1/wallet-balance/',{headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const body:unknown=r.ok?await r.json().catch(()=>null):null;
  const authenticated=r.ok&&object(body)&&body.status!==false&&body.success!==false&&!body.error&&body.status!=='error';
  // Never expose wallet balance, provider account details or credentials.
  return reply({configured:true,authenticated,http:r.status,purchasesEnabled:false});
 }catch{return reply({error:'Connection check unavailable'},503)}
}
