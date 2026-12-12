import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
const networks=['MTN','AIRTEL','GLO','T2','VITEL'];
const services=['networks','data','cable','discos','exams'];
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function rows(v:unknown):unknown[]{if(Array.isArray(v))return v;if(record(v)){for(const k of ['results','plans','data','networks','discos','exams','packages']){if(Array.isArray(v[k]))return v[k] as unknown[];if(record(v[k])){const a=rows(v[k]);if(a.length)return a;}}}return [];}
export async function GET(request:Request){
 const q=new URL(request.url).searchParams;const service=q.get('service')||'data';const network=q.get('network')||'MTN';const cable=q.get('cable')||'DSTV';
 if(!services.includes(service)||!networks.includes(network)||!['DSTV','GOTV','STARTIMES'].includes(cable))return NextResponse.json({error:'Invalid catalog request'},{status:400});
 const url=new URL('/api/v1/plans/'+service,'https://bilalsadasub.com');
 if(service==='data')url.searchParams.set('network',network);
 if(service==='cable')url.searchParams.set('cable',cable);
 try{
 const key=process.env.BILAL_API_KEY;
 const res=await fetch(url,{headers:{Accept:'application/json',...(key?{Authorization:'Token '+key}:{})},next:{revalidate:60},redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error('Provider unavailable');
 const body:unknown=await res.json();const list=rows(body);
 if(service!=='data')return NextResponse.json({available:false,error:'Catalog response mapping not yet verified'},{status:503});
 const plans=list.flatMap(v=>{
 if(!record(v)||String(v.network).toUpperCase()!==network||v.disabled===true||v.active===false||v.is_active===false)return [];
 const id=Number(v.plan_id??v.id??v.data_plan_id);const size=v.plan??v.plan_name??v.name??v.size;const type=v.type??v.plan_type??v.planType;const validity=v.plan_day??v.validity??v.duration;const cost=Number(v.amount??v.price??v.api_price);
 if(!Number.isSafeInteger(id)||id<=0||typeof size!=='string'||typeof type!=='string'||typeof validity!=='string'||!Number.isFinite(cost)||cost<=0||cost>10000000)return [];
 const retail=Math.ceil((cost+(cost<100?20:cost<1000?50:cost<5000?100:cost*.05))/5)*5;
 return [{id,network,category:type,size,validity,price:retail}];
 });
 if(!plans.length)throw Error('No compatible catalog rows');
 return NextResponse.json({plans,source:'bilal',purchasable:false},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Live catalog temporarily unavailable'},{status:503});}
}
