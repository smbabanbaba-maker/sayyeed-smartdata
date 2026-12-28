import type {CatalogItem} from './catalog-identity';
export type Row=Record<string,unknown>;
export type SupplierItem=CatalogItem&{vendor?:{id:number;name:string;path:string}};
type Option={value:string;label:string};
export type AlrahuzCatalog={items:SupplierItem[];countries?:Option[];operators?:Option[];live:boolean;asOf?:string};
const obj=(v:unknown):Row=>v&&typeof v==='object'&&!Array.isArray(v)?v as Row:{};
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.map(obj):[];
const str=(v:unknown)=>typeof v==='string'?v.trim():'';
const num=(v:unknown)=>typeof v==='number'||(typeof v==='string'&&/^\d+(\.\d+)?$/.test(v))?Number(v):NaN;
const host='https://www.alrahuzdata.com.ng/api/v1/';
export async function supplierGet(path:string):Promise<Row>{
 const key=process.env.ALRAHUZ_API_TOKEN;
 if(!key||/\s/.test(key))throw Error('Catalog not configured');
 const r=await fetch(host+path,{headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('Catalog unavailable');
 const d=obj(await r.json());if(d.status===false||d.success===false||d.error)throw Error('Catalog unavailable');return d;
}
const data=(d:Row)=>obj(d.data);
const options=(v:unknown,code='code'):Option[]=>rows(v).map(r=>({value:str(r[code]),label:str(r.name)})).filter(r=>r.value&&r.label);
const price=(r:Row)=>num(r.effective_amount??r.amount);
export async function loadAlrahuzCatalog(service:string,query:URLSearchParams,get=supplierGet):Promise<AlrahuzCatalog>{
 const items:SupplierItem[]=[];
 const add=(name:string,brand:string,p:number,extra:Partial<SupplierItem>={})=>{
  if(name&&brand&&Number.isFinite(p)&&p>0&&p<=10000000)items.push({name,brand,price:p,currency:'NGN',...extra});
 };
 const result=(extras:Partial<AlrahuzCatalog>={}):AlrahuzCatalog=>{
  const unique=[...new Map(items.map(p=>[JSON.stringify([p.name,p.brand,p.price,p.countryCode]),p])).values()];
  return {items:unique.sort((a,b)=>a.price-b.price||a.name.localeCompare(b.name)).map((p,i)=>({...p,planId:i+1})),live:true,...extras};
 };
 if(service==='sms'){add('Per SMS unit (one page)','Bulk SMS',2.5);return result({live:false,asOf:'2026-12-21'});}
 if(service==='offline'){
  const billers=rows((await get('billers/?category=offline')).data);
  for(const b of billers){
   if(str(b.status)!=='active')continue;
   for(const p of rows(b.plans)){
    if(p.is_offline_plan!==true)continue;
    // These Airtel plans were confirmed unavailable in the supplied ALRAHUZ catalog.
    if([525,820,817].includes(num(p.id)))continue;
    add([str(p.name),str(p.plan_type??b.plan_type),str(p.validity)].filter(Boolean).join(' · '),str(p.network??b.network)||str(b.name),price(p));
   }
  }
  return result();
 }
 if(['exam','voice','router','smile','alpha','kirani'].includes(service)){
  const category=service==='exam'?'education':service==='router'?'router_mifi':'internet';
  const billers=rows((await get('billers/?category='+category)).data);
  for(const b of billers){
   const name=str(b.name);if(str(b.status)!=='active')continue;
   const alias=['smile','alpha','kirani'].find(x=>name.toLowerCase().startsWith(x));
   if(['smile','alpha','kirani'].includes(service)&&alias!==service)continue;
   if(service==='voice'&&alias)continue; // dedicated brand pages avoid duplicate products
   for(const p of rows(b.plans)){const id=num(p.id);add([str(p.name),str(p.validity)].filter(Boolean).join(' · '),name,price(p),service!=='exam'&&Number.isSafeInteger(id)&&id>0?{vendor:{id,name:str(p.name),path:service==='router'?'billers/router-mifi/purchase/':'billers/internet/purchase/'}}:{});}
  }return result();
 }
 if(service==='datacard'){
  const d=await get('billers/data-card/plans/');
  for(const p of rows(d.data))add([str(p.plan),str(p.plan_type),str(p.month_validate)].filter(Boolean).join(' · '),str(p.network_name??p.network),num(p.datacard_plan_amount??p.amount));
  return result();
 }
 if(service==='coupon'){
  const nets=rows((await get('billers/data-coupon/networks/')).data).filter(n=>/^[a-z0-9-]{1,48}$/.test(str(n.biller_slug??n.slug))).slice(0,12);
  const catalogs=await Promise.all(nets.map(async n=>({network:str(n.name??n.network),plans:rows(data(await get('billers/data-coupon/plans/?biller_slug='+encodeURIComponent(str(n.biller_slug??n.slug)))).plans)})));
  for(const c of catalogs)for(const p of c.plans)add([str(p.plan),str(p.plan_type),str(p.month_validate)].filter(Boolean).join(' · '),str(p.network_name??p.network)||c.network,num(p.datacard_plan_amount??p.amount));
  return result();
 }
 if(service==='recharge'){
  const nets=rows((await get('billers/recharge-pin/networks/')).data).filter(r=>num(r.available)>0&&/^(mtn|glo|airtel|t2mobile)$/.test(str(r.slug)));
  const sets=await Promise.all(nets.map(async r=>data(await get('billers/recharge-pin/denominations/?biller_slug='+encodeURIComponent(str(r.slug))))));
  for(const s of sets)for(const p of rows(s.denominations)){const cost=num(p.amount_to_pay),face=num(p.denomination);if(num(p.available_count)>0&&cost<=face&&face>0)add('₦'+face.toLocaleString('en-NG')+' Recharge PIN',str(s.network),cost);}
  return result();
 }
 if(service==='airtimecash'){
  const d=await get('billers/airtime-cash/billers/');
  for(const b of rows(d.billers)){const rate=num(b.rate_pct),min=num(b.min_amount),max=num(b.max_amount);if(rate<=100&&min>0&&max>=min)add('₦'+min.toLocaleString()+' – ₦'+max.toLocaleString()+' airtime',str(b.name),rate,{currency:'PCT'});}
  return result();
 }
 if(['esim','giftcards','international'].includes(service)){
  const endpoint=service==='esim'?'esim/regions/':service==='giftcards'?'gift-cards/countries/':'international-airtime/countries/';
  const countryRows=data(await get(endpoint));
  const countries=options(service==='esim'?countryRows.regions:countryRows.countries);
  const country=query.get('country')||'';
  const selected=countries.find(c=>c.value===country);
  if(!selected)return result({countries});
  const q=encodeURIComponent(country);
  if(service==='esim'){
   const d=data(await get('esim/packages/?regionCode='+q));
   for(const p of rows(d.packages))if(str(p.type)==='BASE')add(str(p.name),'eSIM',num(p.priceInNaira),{country:selected.label,countryCode:country});
   return result({countries});
  }
  if(service==='giftcards'){
   const d=data(await get('gift-cards/operators/?countryCode='+q));const operators=options(d.operators,'id');
   const operator=operators.find(o=>o.value===query.get('operator'));
   if(!operator)return result({countries,operators});
   const p=data(await get('gift-cards/products/?operator_id='+encodeURIComponent(operator.value)));
   for(const r of rows(p.products))if(str(r.priceType)==='FIXED')add(str(r.name),operator.label,num(r.priceNgn??r.priceInNaira),{country:selected.label,countryCode:country});
   return result({countries,operators});
  }
  const kind=query.get('kind')==='DATA'?'DATA':'AIRTIME';
  const d=data(await get('international-airtime/operators/?country='+q+'&kind='+kind));
  for(const o of rows(d.operators)){
   const brand=str(o.name),range=obj(o.range);
   if(str(o.denominationType)==='RANGE') {
    const min=num(range.min),max=num(range.max),ngnMin=num(range.ngnMin),ngnMax=num(range.ngnMax);
    if(max>=min&&ngnMax>=ngnMin){add('Minimum · '+min+' '+str(o.currency),brand,ngnMin,{country:selected.label,countryCode:country});add('Maximum · '+max+' '+str(o.currency),brand,ngnMax,{country:selected.label,countryCode:country});}
   }
   for(const p of rows(o.options))add(str(p.name)||str(p.description)||String(p.amount??''),brand,num(p.priceNgn??p.priceInNaira??p.amountNgn??p.ngnAmount),{country:selected.label,countryCode:country});
  }return result({countries});
 }
 throw Error('Unknown service');
}
