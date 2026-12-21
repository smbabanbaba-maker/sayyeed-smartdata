import {admin} from '../../../lib/nomba';
import {tosyMeterValidation,tosySmartcardValidation} from '../../../lib/tosy';
import {tosyDiscos,tosyCableNetworks} from '../../../lib/tosy-catalog';
export const dynamic='force-dynamic';
export const maxDuration=30;
const reply=(status:string,extra:object={},code=200)=>Response.json({status,...extra},{status:code,headers:{'Cache-Control':'private, no-store'}});
const row=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
const positive=(x:unknown)=>x===true||typeof x==='string'&&['success','successful','verified','valid','true'].includes(x.toLowerCase());
const negative=(x:unknown)=>typeof x==='string'&&['invalid','not found','not_found'].includes(x.toLowerCase());
function parse(body:unknown){
 const root=row(body),d=row(root.data),nested=row(root.result);
 const fields=[root,d,nested];
 if(fields.some(r=>r.error||r.errors||r.success===false||r.status===false||r.valid===false||r.verified===false)){
  return fields.some(r=>negative(r.status)||negative(r.message)||r.valid===false||r.verified===false)?{status:'invalid' as const}:{status:'unavailable' as const};
 }
 const explicit=fields.some(r=>[r.status,r.success,r.valid,r.verified,r.isVerified].some(positive));
 if(!explicit)return {status:'unavailable' as const};
 const values=fields.flatMap(r=>['customer_name','customerName','Customer_Name','CustomerName','name'].map(k=>r[k])).filter((v):v is string=>typeof v==='string'&&v.trim().length>1&&v.trim().length<=120&&!/[<>\u0000-\u001f]/.test(v));
 const name=values[0]?.trim();
 return name?{status:'verified' as const,name}:{status:'unavailable' as const};
}
async function lookup(host:string,path:string,token:string|undefined){
 if(!token)return {status:'unavailable' as const};
 try{
  const r=await fetch(host+path,{headers:{Authorization:'Token '+token,Accept:'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!r.ok)return {status:'unavailable' as const};
  return parse(await r.json());
 }catch{return {status:'unavailable' as const}}
}
export async function POST(req:Request){
 try{
  const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if(!token)return reply('signin',{},401);
  const db=admin(),{data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email_confirmed_at)return reply('signin',{},401);
  const {kind,provider,recipient,meterType}=await req.json();
  if(typeof provider!=='string'||typeof recipient!=='string'||!/^\d{6,20}$/.test(recipient))return reply('invalid',{},400);
  let primary:string,fallback:string;
  if(kind==='meter'){
   const disco=tosyDiscos.find(d=>d.name===provider);
   if(!disco||!['Prepaid','Postpaid'].includes(meterType))return reply('invalid',{},400);
   primary=tosyMeterValidation(disco.id,recipient,meterType).path;
   fallback='/api/validatemeter/?'+new URLSearchParams({meternumber:recipient,disconame:disco.name,mtype:meterType});
  }else if(kind==='cable'){
   const network=provider.toUpperCase().replace(/\s/g,'');
   if(!Object.hasOwn(tosyCableNetworks,network))return reply('invalid',{},400);
   primary=tosySmartcardValidation(network,recipient).path;
   fallback='/api/validateiuc/?'+new URLSearchParams({smart_card_number:recipient,cablename:network});
  }else return reply('invalid',{},400);
  // Reuse the existing atomic hourly per-account lookup limit; no user wallet debit.
  const cap=await db.rpc('sayyeed_faiz_claim_lookup',{p_user:user.id});
  if(cap.error||cap.data!==true)return reply(cap.error?'unavailable':'limited',{},cap.error?503:429);
  const first=await lookup('https://tosyconcept.com',primary,process.env.TOSY_API_KEY);
  const result=first.status==='unavailable'?await lookup('https://www.alrahuzdata.com.ng',fallback,process.env.ALRAHUZ_API_KEY):first;
  return reply(result.status,result.status==='verified'?{name:result.name}:{});
 }catch{return reply('unavailable',{},503)}
}
