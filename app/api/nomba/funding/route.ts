import {findAccount} from '../../../../lib/nomba-lookup';
import {admin,enabled,provider} from '../../../../lib/nomba';
export function GET(req:Request){return lookup(req,false)}
export function POST(req:Request){return lookup(req,true)}
async function lookup(req:Request,create:boolean){
 let stage='session',providerStatus=0;
 const fail=(status=503)=>Response.json({stage,providerStatus,error:'Bank funding is unavailable. Please do not transfer money.'},{status});
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token)return fail(401);
 try{
 const db=admin();
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user)return fail(401);
 if(!enabled(user.id))return fail(403);
 const ref='es-'+user.id.replaceAll('-','');
 stage="authentication";
 const call=await provider();
 const base='/accounts/virtual';

 stage='storage';
 const saved=await db.from('sayyeed_nomba_live_accounts').select('account_number').eq('user_id',user.id).maybeSingle();
 if(saved.error)return fail();
 stage='lookup';
 let res=await findAccount(call,ref,saved.data?.account_number);
 if(!res)return fail();
 if(res.status===404&&!saved.data&&!create)return Response.json({missing:true},{headers:{'Cache-Control':'no-store'}});
 if(create&&res.status===404&&!saved.data){stage='creation';res=await call(base,{accountRef:ref,accountName:'EL SAYYEED SUB '+ref.slice(-6)});}
 if(!res.ok){
 providerStatus=res.status;
 console.warn('Nomba virtual account',stage,providerStatus);
 return fail();
 }
 stage='verification';
 const {code,data:a}=await res.json();
 if(code!=='00'||a?.accountRef!==ref||a.currency!=='NGN'||a.mode==='SIMULATED'||a.expired!==false||
 !/^\d{10}$/.test(a.bankAccountNumber)||!a.bankName||!a.bankAccountName)return fail();
 stage='storage';
 const number=String(a.bankAccountNumber);
 if(saved.data?saved.data.account_number!==number:(await db.from('sayyeed_nomba_live_accounts').insert({user_id:user.id,account_ref:ref,account_number:number})).error)return fail();
 return Response.json({bank:a.bankName,name:a.bankAccountName,number,pilot:process.env.NOMBA_FUNDING_ENABLED!=='true'},{headers:{'Cache-Control':'no-store'}});
 }catch{return fail()}
}
