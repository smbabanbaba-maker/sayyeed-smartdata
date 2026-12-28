import {operator} from '../../../../lib/faiz-operator';
import {readPricing,pricingServices} from '../../../../lib/pricing-policy';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:Request){
 try{const auth=await operator(req);if(!auth)return reply({error:'Not authorized'},403);
 const [policy,audit]=await Promise.all([readPricing(auth.db),auth.db.from('sayyeed_pricing_audit').select('id,before_policy,after_policy,created_at').order('created_at',{ascending:false}).limit(20)]);
 if(audit.error)return reply({error:'History unavailable'},503);return reply({policy,audit:audit.data});
 }catch{return reply({error:'Unavailable'},503)}
}
const validBps=(n:unknown)=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=10000;
export async function POST(req:Request){
 try{const auth=await operator(req);if(!auth)return reply({error:'Not authorized'},403);
 const x=await req.json();
 if(!Number.isSafeInteger(x.version)||x.confirm!==true||!(x.global_bps===null||validBps(x.global_bps))||!x.overrides||typeof x.overrides!=='object'||Array.isArray(x.overrides)||!Array.isArray(x.paused))return reply({error:'Invalid pricing settings'},400);
 const allowed=new Set<string>(pricingServices);
 // Discard the retired Alrahuz markup key instead of allowing it to reappear.
 const overrides=Object.fromEntries(Object.entries(x.overrides).filter(([s])=>s!=='Data · Alrahuz'));
 const paused=[...new Set(x.paused.filter((s:unknown)=>s!=='Data · Alrahuz'))];
 if(Object.entries(overrides).some(([s,v])=>!allowed.has(s)||!validBps(v))||paused.some((s:unknown)=>typeof s!=='string'||!allowed.has(s)))return reply({error:'Invalid service'},400);
 const r=await auth.db.rpc('sayyeed_update_pricing',{actor_id:auth.uid,expected:x.version,new_global:x.global_bps,new_overrides:overrides,new_paused:paused});
 if(r.error)return reply({error:'Could not save policy'},503);if(Number(r.data)===0)return reply({error:'Another admin changed pricing. Refresh and try again.'},409);
 return reply({policy:await readPricing(auth.db)});
 }catch{return reply({error:'Unavailable'},503)}
}