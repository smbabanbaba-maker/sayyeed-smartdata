import {NextResponse} from 'next/server';
import {providerFor} from '../../../lib/service-providers';
import {tosyDataPlans,tosyCablePlans,tosyDiscos,tosyNetworks} from '../../../lib/tosy-catalog';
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
  return reply({...snapshot,pilot,plans:tosyDataPlans.filter(p=>p.network===network).map(({cost,...p})=>({...p,pilot:pilot&&p.id===TOSY_PILOT_PLAN_ID}))});
 }
 if(service==='networks')return reply({...snapshot,networks:Object.entries(tosyNetworks).map(([name,id])=>({id,name}))});
 if(service==='cable'){
  if(!['DSTV','GOTV','STARTIMES'].includes(cable))return reply({error:'Unsupported cable provider'},400);
  return reply({...snapshot,plans:tosyCablePlans.filter(p=>p.name.toUpperCase().startsWith(cable)).map(({cost,...p})=>({...p,price:cost}))});
 }
 if(service==='discos')return reply({...snapshot,discos:tosyDiscos});
 if(service==='exams')return reply({available:false,source:providerFor('exam'),purchasable:false,error:'Live exam catalog not verified'},503);
 return reply({error:'Invalid catalog request'},400);
}
