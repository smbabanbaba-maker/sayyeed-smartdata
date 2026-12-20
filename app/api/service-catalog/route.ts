import {NextResponse} from 'next/server';
import {admin} from '../../../lib/nomba';
import {providerFor} from '../../../lib/service-providers';
import {countryCode,safeLogo,type CatalogBranding} from '../../../lib/catalog-identity';
import {getFaizDataCatalog} from '../../../lib/faiz-data';
import {mergeDataCatalog,retailCableCatalog} from '../../../lib/retail-catalog';
import {isSak,sakItems} from '../../../lib/bilal-sak';
export const dynamic='force-dynamic';
const bilalPaths:Record<string,string>={giftcards:'/api/giftcard/plans',esim:'/api/esim/plans',smile:'/api/sak/plans',alpha:'/api/sak/plans',kirani:'/api/sak/plans',flights:'/api/flight/search',exam:'/api/v1/plans/exams',airtimecash:'/api/v1/plans/networks'};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const arr=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const str=(v:unknown)=>typeof v==='string'&&v.trim()&&v.length<=200?v.trim():'';
const num=(v:unknown)=>typeof v==='number'||(typeof v==='string'&&v.trim())?Number(v):NaN;
const validCost=(n:number)=>Number.isFinite(n)&&n>0&&n<=10000000;
const retail=(n:number)=>Math.ceil((n+(n<100?20:n<1000?50:n<5000?100:n*.05))/5)*5;
type Item=CatalogBranding&{name:string;price:number;currency:'NGN'|'PCT';planId?:number};
const item=(name:string,cost:number,identity:CatalogBranding={}):Item[]=>name&&validCost(cost)?[{...identity,name:name.slice(0,200),price:retail(cost),currency:'NGN'}]:[];
const logo=(...rows:Record<string,unknown>[])=>rows.flatMap(r=>['logo_url','logo','brand_logo','airline_logo','image_url','image','icon_url','brand_image','logoUrl','imageUrl'].map(k=>safeLogo(r[k]))).find(Boolean);
function identity(row:Record<string,unknown>,group:Record<string,unknown>={},brand?:string,face?:string):CatalogBranding{
 const country=str(row.country)||str(row.country_name)||str(group.country)||str(group.country_name);
 const code=countryCode(row.country_code)||countryCode(row.countryCode)||countryCode(group.country_code)||countryCode(group.countryCode)||countryCode(country);
 return {brand:brand||str(row.brand)||str(group.brand)||undefined,face,country:country||undefined,countryCode:code,logo:logo(row,group)};
}
const failure=(status:number,message:string)=>NextResponse.json({available:false,message,items:[],purchasable:false},{status,headers:{'Cache-Control':'no-store'}});
const success=(items:Item[],sandbox=false)=>NextResponse.json({available:true,items:items.slice(0,300),sandbox,purchasable:false},{headers:{'Cache-Control':'no-store'}});
const enabled=(r:Record<string,unknown>)=>r.active!==false&&r.disabled!==true&&r.is_active!==false;
function bilalItems(service:string,body:unknown):Item[]{
 if(!obj(body)||body.status!=='success')return [];
 const rows=arr(body.data);
 if(service==='exam')return rows.flatMap(p=>obj(p)&&enabled(p)?item(str(p.exam_name),num(p.amount),identity(p,{},str(p.exam_name))):[]);
 if(service==='airtimecash')return rows.flatMap<Item>(p=>{
  if(!obj(p)||!enabled(p))return [];
  const rate=num(p.buyback_pct),name=str(p.network);
  return name&&Number.isFinite(rate)&&rate>0&&rate<=100?[{...identity(p,{},name),name,price:rate,currency:'PCT'}]:[];
 });
 if(service==='esim')return rows.flatMap(group=>obj(group)?arr(group.plans).flatMap(p=>obj(p)&&enabled(p)?item(str(p.name),num(p.price_ngn),identity(p,{...group,country:group.country||group.country_name||group.region||(countryCode(group.name)?group.name:undefined)},str(p.operator)||str(group.operator))):[]):[]);
 if(isSak(service))return sakItems(body).map(p=>({...p,...(service==='smile'?{brand:'Smile'}:{})}));
 if(service==='giftcards')return rows.flatMap(group=>{
  if(!obj(group)||!str(group.name))return [];
  return arr(group.variants).flatMap(v=>{
   if(!obj(v)||!enabled(v))return [];
   const min=num(v.local_min),max=num(v.local_max),rate=num(v.selling_rate),fixed=num(v.amount_naira);
   const currency=str(v.currency),country=str(v.country);
   if(!currency||!Number.isFinite(min)||min<=0||!Number.isFinite(max)||max<min)return [];
   const range=v.is_range===true;
   const face=range?'From '+min+' '+currency:max+' '+currency;
   const price=range?min*rate:validCost(fixed)?fixed:max*rate;
   return item([str(group.name),country,face].filter(Boolean).join(' · '),price,identity(v,group,str(group.name),face));
  });
 });
 if(service==='flights')return rows.flatMap(p=>obj(p)&&p.currency==='NGN'&&str(p.airline)&&str(p.flight_id)?item([str(p.airline),str(p.departure),str(p.arrival),str(p.cabin)].filter(Boolean).join(' · '),num(p.price),identity(p,{},str(p.airline))):[]);
 return [];
}
export async function GET(req:Request){
 const query=new URL(req.url).searchParams;
 const service=query.get('service')||'';
 if(service==='data'||service==='data2'||service==='faizdata'){
  const selection=service==='data'?'1':'2';
  const list=selection==='2'?await getFaizDataCatalog().catch(()=>({items:[]})):{items:[]};
  const items=mergeDataCatalog(list.items,selection);
  return NextResponse.json({available:items.length>0,items,sandbox:false,purchasable:false,live:false},{headers:{'Cache-Control':'no-store'}});
 }
 if(service==='cable')return NextResponse.json({available:true,items:retailCableCatalog(),sandbox:false,purchasable:false,live:false},{headers:{'Cache-Control':'no-store'}});
 const provider=providerFor(service);
 if(!provider)return failure(400,'Unknown service');
 try{
  if(provider==='bilal'&&Object.hasOwn(bilalPaths,service)){
   const key=process.env.BILAL_API_KEY;
   if(!key||key.startsWith('sk_test_'))return failure(503,'Service catalog unavailable');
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
   if(['smile','alpha','kirani'].includes(service))url.searchParams.set('type',service);
   if(service==='airtimecash')url.searchParams.set('service','cash');
   const res=await fetch(url,{headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000),...(service==='flights'?{cache:'no-store' as const}:{next:{revalidate:60}})});
   if(!res.ok)return failure(503,'Service catalog temporarily unavailable');
   const body:unknown=await res.json();
   if(!obj(body)||body.status!=='success'||!Array.isArray(body.data))return failure(503,'Service response unavailable');
   const items=bilalItems(service,body);
   if(!items.length&&service!=='flights')return failure(503,'No offers available');
   return success(items,key.startsWith('sk_test_'));
  }
  if(provider!=='faiz')return failure(503,'Service catalog not available');
  // Faiz endpoints must come from the operator's verified API documentation.
  const key=process.env.VTU_API_KEY;
  const raw=process.env.FAIZ_CATALOG_CONFIG;
  if(!key||!raw)return failure(503,'Service catalog unavailable');
  const config:unknown=JSON.parse(raw);
  if(!obj(config)||!obj(config[service]))return failure(503,'Service catalog unavailable');
  const c=config[service] as Record<string,unknown>;
  if(typeof c.path!=='string'||!/^\/api\/[a-zA-Z0-9/_-]+$/.test(c.path)||typeof c.items!=='string'||typeof c.name!=='string'||typeof c.price!=='string')return failure(503,'Service catalog unavailable');
  const res=await fetch(new URL(c.path,'https://faizsmartdata.com'),{headers:{Authorization:'Bearer '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(10000),next:{revalidate:60}});
  if(!res.ok)return failure(503,'Service catalog temporarily unavailable');
  let list:unknown=await res.json();
  if(c.items!=='$')for(const segment of c.items.split('.'))list=obj(list)?list[segment]:undefined;
  const items=arr(list).slice(0,1000).flatMap(v=>obj(v)&&enabled(v)?item(str(v[c.name as string]),num(v[c.price as string]),identity(v)):[]);
  if(!items.length)return failure(503,'No offers available');
  return success(items);
 }catch{return failure(503,'Provider catalog temporarily unavailable')}
}
