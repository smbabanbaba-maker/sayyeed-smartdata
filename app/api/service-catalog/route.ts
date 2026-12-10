import {NextResponse} from 'next/server';
export const dynamic='force-dynamic';
// Only documented, read-only catalogue paths configured by the operator.
// Never accept upstream URLs, methods, headers or credentials from a browser.
const allowed=['airtime','cable','electricity','exam','giftcards','esim','sak','flights','sms','kyc','virtualcards','transfer','airtimecash','validation','data'];
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const failure=(status:number,message:string)=>NextResponse.json({available:false,message,items:[],purchasable:false},{status,headers:{'Cache-Control':'no-store'}});
export async function GET(req:Request){
 const service=new URL(req.url).searchParams.get('service')||'';
 if(!allowed.includes(service))return failure(400,'Unknown service');
 const entries=await Promise.all(['BILAL','FAIZ'].map(async provider=>{
  const raw=process.env[provider+'_CATALOG_CONFIG'];
  if(!raw)return [];
  try{
   const config:unknown=JSON.parse(raw);
   if(!obj(config)||!obj(config[service]))return [];
   const c=config[service] as Record<string,unknown>;
   if(typeof c.path!=='string'||!/^\/api\/[a-zA-Z0-9/_-]+$/.test(c.path)||typeof c.items!=='string'||typeof c.name!=='string'||typeof c.price!=='string')return [];
   const host=provider==='BILAL'?'https://bilalsadasub.com':'https://faizsmartdata.com';
   const key=provider==='BILAL'?process.env.BILAL_API_KEY:process.env.VTU_API_KEY;
   if(!key)return [];
   const res=await fetch(new URL(c.path,host),{headers:{Authorization:(provider==='BILAL'?'Token ':'Bearer ')+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});
   if(!res.ok)return [];
   const body:unknown=await res.json();
   let list:unknown=body;
   if(c.items!=='$')for(const segment of c.items.split('.'))list=obj(list)?list[segment]:undefined;
   if(!Array.isArray(list))return [];
   return list.slice(0,1000).flatMap(v=>{
    if(!obj(v)||v.active===false||v.disabled===true||v.is_active===false)return [];
    const name=v[c.name as string],rawPrice=v[c.price as string];
    if(typeof name!=='string'||!name.trim()||name.length>200||(typeof rawPrice!=='number'&&typeof rawPrice!=='string')||String(rawPrice).trim()==='')return [];
    const price=Number(rawPrice);
    if(!Number.isFinite(price)||price<=0||price>10000000)return [];
    const retail=Math.ceil((price+(price<100?20:price<1000?50:price<5000?100:price*.05))/5)*5;
    return [{name,price:retail,currency:'NGN'}];
   });
  }catch{return []}
 }));
 const items=entries.flat();
 if(!items.length)return failure(503,'Live service catalogue not configured or unavailable');
 return NextResponse.json({available:true,items,purchasable:false},{headers:{'Cache-Control':'no-store'}});
}
