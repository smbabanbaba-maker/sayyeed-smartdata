import {NextResponse} from 'next/server';
import {admin} from '../../../lib/nomba';
export const dynamic='force-dynamic';
const faizServices=new Set(['airtime','electricity','exam','sms','kyc','virtualcards','transfer','airtimecash','validation']);
const bilalPaths:Record<string,string>={giftcards:'/api/giftcard/plans',esim:'/api/esim/plans',sak:'/api/sak/plans',flights:'/api/flight/search'};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const arr=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const str=(v:unknown)=>typeof v==='string'&&v.trim()&&v.length<=200?v.trim():'';
const num=(v:unknown)=>typeof v==='number'||(typeof v==='string'&&v.trim())?Number(v):NaN;
const validCost=(n:number)=>Number.isFinite(n)&&n>0&&n<=10000000;
const retail=(n:number)=>Math.ceil((n+(n<100?20:n<1000?50:n<5000?100:n*.05))/5)*5;
type Item={name:string;price:number;currency:'NGN'};
const item=(name:string,cost:number):Item[]=>name&&validCost(cost)?[{name:name.slice(0,200),price:retail(cost),currency:'NGN'}]:[];
const failure=(status:number,message:string)=>NextResponse.json({available:false,message,items:[],purchasable:false},{status,headers:{'Cache-Control':'no-store'}});
const success=(items:Item[],source:string,sandbox=false)=>NextResponse.json({available:true,items:items.slice(0,300),source,sandbox,purchasable:false},{headers:{'Cache-Control':'no-store'}});
const enabled=(r:Record<string,unknown>)=>r.active!==false&&r.disabled!==true&&r.is_active!==false;
function bilalItems(service:string,body:unknown):Item[]{
 if(!obj(body)||body.status!=='success')return [];
 const rows=arr(body.data);
 if(service==='esim')return rows.flatMap(group=>obj(group)?arr(group.plans).flatMap(p=>obj(p)&&enabled(p)?item(str(p.name),num(p.price_ngn)):[]):[]);
 if(service==='sak')return rows.flatMap(p=>obj(p)&&enabled(p)?item(str(p.plan_name),num(p.price)):[]);
 if(service==='giftcards')return rows.flatMap(group=>{
  if(!obj(group)||!str(group.name))return [];
  return arr(group.variants).flatMap(v=>{
   if(!obj(v)||!enabled(v))return [];
   const min=num(v.local_min),max=num(v.local_max),rate=num(v.selling_rate),fixed=num(v.amount_naira);
   const currency=str(v.currency),country=str(v.country);
   if(!currency||!Number.isFinite(min)||min<=0||!Number.isFinite(max)||max<min)return [];
   const range=v.is_range===true;
   const face=range?'From '+min+' '+currency:min+' '+currency;
   const price=range?min*rate:fixed;
   return item([str(group.name),country,face].filter(Boolean).join(' · '),price);
  });
 });
 if(service==='flights')return rows.flatMap(p=>obj(p)&&p.currency==='NGN'&&str(p.airline)&&str(p.flight_id)?item([str(p.airline),str(p.departure),str(p.arrival),str(p.cabin)].filter(Boolean).join(' · '),num(p.price)):[]);
 return [];
}
export async function GET(req:Request){
 const query=new URL(req.url).searchParams;
 const service=query.get('service')||'';
 if(!faizServices.has(service)&&!Object.hasOwn(bilalPaths,service)){
  if(['data','cable','recharge'].includes(service))return failure(503,'Tosy catalog is not configured yet');
  return failure(400,'Unknown service');
 }
 try{
  if(Object.hasOwn(bilalPaths,service)){
   const key=process.env.BILAL_API_KEY;
   if(!key)return failure(503,'Bilal credentials unavailable');
   const url=new URL(bilalPaths[service],'https://bilalsadasub.com');
   if(service==='flights'){
    const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
    if(!token)return failure(401,'Sign in to search flights');
    const {data:{user},error}=await admin().auth.getUser(token);
    if(error||!user?.email_confirmed_at)return failure(401,'Sign in to search flights');
    const origin=(query.get('origin')||'').toUpperCase(),destination=(query.get('destination')||'').toUpperCase(),date=query.get('departure_date')||'',adults=Number(query.get('adults'));
    if(!/^[A-Z]{3}$/.test(origin)||!/^[A-Z]{3}$/.test(destination)||origin===destination||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date<new Date().toISOString().slice(0,10)||!Number.isSafeInteger(adults)||adults<1||adults>9)return failure(400,'Enter valid airport codes, date and passengers');
    for(const [k,v] of Object.entries({origin,destination,departure_date:date,adults:String(adults),cabin:'economy'}))url.searchParams.set(k,v);
   }
   if(service==='sak'){
    // The documented provider filter can be required by an upstream implementation.
    const parts=await Promise.allSettled(['smile','alpha','kirani'].map(async type=>{
     const u=new URL(url);u.searchParams.set('type',type);
     const res=await fetch(u,{headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000),next:{revalidate:60}});
     if(!res.ok)return [];
     return bilalItems(service,await res.json());
    }));
    const items=parts.flatMap(p=>p.status==='fulfilled'?p.value:[]);
    if(!items.length)return failure(503,'Bilal SAK catalog temporarily unavailable');
    const unique=[...new Map(items.map(p=>[p.name+'|'+p.price,p])).values()];
    return success(unique,'bilal',key.startsWith('sk_test_'));
   }
   const res=await fetch(url,{headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000),...(service==='flights'?{cache:'no-store' as const}:{next:{revalidate:60}})});
   if(!res.ok)return failure(503,'Bilal catalog temporarily unavailable');
   const body:unknown=await res.json();
   if(!obj(body)||body.status!=='success'||!Array.isArray(body.data))return failure(503,'Bilal response unavailable');
   const items=bilalItems(service,body);
   if(!items.length&&service!=='flights')return failure(503,'No compatible Bilal offers returned');
   return success(items,'bilal',key.startsWith('sk_test_'));
  }
  // Faiz endpoints must come from the operator's verified API documentation.
  const key=process.env.VTU_API_KEY;
  const raw=process.env.FAIZ_CATALOG_CONFIG;
  if(!key||!raw)return failure(503,'Faiz catalog endpoints are not configured yet');
  const config:unknown=JSON.parse(raw);
  if(!obj(config)||!obj(config[service]))return failure(503,'Faiz service catalog unavailable');
  const c=config[service] as Record<string,unknown>;
  if(typeof c.path!=='string'||!/^\/api\/[a-zA-Z0-9/_-]+$/.test(c.path)||typeof c.items!=='string'||typeof c.name!=='string'||typeof c.price!=='string')return failure(503,'Invalid Faiz catalog configuration');
  const res=await fetch(new URL(c.path,'https://faizsmartdata.com'),{headers:{Authorization:'Bearer '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(10000),next:{revalidate:60}});
  if(!res.ok)return failure(503,'Faiz catalog temporarily unavailable');
  let list:unknown=await res.json();
  if(c.items!=='$')for(const segment of c.items.split('.'))list=obj(list)?list[segment]:undefined;
  const items=arr(list).slice(0,1000).flatMap(v=>obj(v)&&enabled(v)?item(str(v[c.name as string]),num(v[c.price as string])):[]);
  if(!items.length)return failure(503,'No compatible Faiz offers returned');
  return success(items,'faiz');
 }catch{return failure(503,'Provider catalog temporarily unavailable')}
}
