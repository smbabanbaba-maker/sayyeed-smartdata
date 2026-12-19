import {NextResponse} from 'next/server';
import {providerFor} from '../../../lib/service-providers';
import {tosyDataPlans,tosyNetworks} from '../../../lib/tosy-catalog';
import {admin} from '../../../lib/nomba';
import {tosyPilotAllowed,TOSY_PILOT_PLAN_ID} from '../../../lib/tosy';
export const dynamic='force-dynamic';
const reply=(v:object,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(request:Request){
 const q=new URL(request.url).searchParams;
 const service=q.get('service')||'data';
 const network=q.get('network')||'MTN';
 const cable=q.get('cable')||'DSTV';
 const snapshot={available:true,source:'tosy',live:false,purchasable:false,asOf:'2026-12-17'};
 if(service==='data'){
  if(!Object.hasOwn(tosyNetworks,network))return reply({error:'Unsupported network'},400);
  let pilot=false;
  const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
  if(network==='MTN'&&token){
   try{const {data:{user},error}=await admin().auth.getUser(token);pilot=!error&&!!user?.email_confirmed_at&&tosyPilotAllowed(user.id)}catch{}
  }
  if(!pilot)return reply({available:false,purchasable:false,error:'Live data checkout has not been verified',plans:[]},503);
  return reply({...snapshot,pilot,plans:tosyDataPlans.filter(p=>p.network===network&&p.id===TOSY_PILOT_PLAN_ID).map(({cost,...p})=>({...p,pilot:true}))});
 }
 if(service==='networks')return reply({...snapshot,networks:Object.entries(tosyNetworks).map(([name,id])=>({id,name}))});
 if(service==='cable'){
  if(!['DSTV','GOTV','STARTIMES'].includes(cable))return reply({error:'Unsupported cable provider'},400);
  return reply({available:false,purchasable:false,error:'Live cable pricing has not been verified',plans:[]},503);
 }
 if(service==='discos')return reply({available:false,purchasable:false,error:'Live electricity providers have not been verified',discos:[]},503);
 if(service==='exams')return reply({available:false,source:providerFor('exam'),purchasable:false,error:'Live exam catalog not verified'},503);
 return reply({error:'Invalid catalog request'},400);
}
