import {NextResponse} from 'next/server';
import {providerFor} from '../../../lib/service-providers';
import {tosyDataPlans,tosyCablePlans,tosyDiscos,tosyNetworks} from '../../../lib/tosy-catalog';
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
  return reply({...snapshot,plans:tosyDataPlans.filter(p=>p.network===network).map(({cost,...p})=>p)});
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
