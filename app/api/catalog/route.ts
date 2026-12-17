import {NextResponse} from 'next/server';
import {providerFor} from '../../../lib/service-providers';
export const dynamic='force-dynamic';
// The signed-in Tosy documentation is required before live routes can be mapped.
// Never return Bilal data or unverified price snapshots as a live Tosy quote.
export async function GET(request:Request){
 const q=new URL(request.url).searchParams;
 const service=q.get('service')||'data';
 const allowed=['networks','data','cable','discos','exams'];
 if(!allowed.includes(service))return NextResponse.json({error:'Invalid catalog request'},{status:400});
 const id=service==='networks'?'data':service==='discos'?'electricity':service==='exams'?'exam':service;
 return NextResponse.json({available:false,source:providerFor(id),purchasable:false,error:'Selected provider live catalog not verified yet'},{status:503,headers:{'Cache-Control':'no-store'}});
}
