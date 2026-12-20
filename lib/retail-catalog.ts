import {tosyDataPlans,tosyCablePlans,verifiedTosy} from './tosy-catalog.ts';
import type {FaizDataOffer} from './faiz-data.ts';
// Customer-facing catalogue: only retail data, network brands and plan
// descriptions. Upstream product IDs and supplier labels stay server-side.
export type RetailPlan={name:string;brand:string;price:number;currency:'NGN';planId:number};
export function mergeDataCatalog(extra:readonly FaizDataOffer[],selection:'1'|'2'|'both'='both'):RetailPlan[]{
 const rows:Array<Omit<RetailPlan,'planId'>>=[
  ...(selection==='2'?[]:tosyDataPlans).map(p=>({name:[p.network==='T2'?'9mobile':p.network,p.category,p.size,verifiedTosy.has(p.id)?p.validity:'Validity unconfirmed'].join(' · '),brand:p.network==='T2'?'9MOBILE':p.network,price:p.price,currency:'NGN' as const})),
  ...(selection==='1'?[]:extra).map(p=>({name:p.name,brand:p.brand==='T2'?'9MOBILE':p.brand,price:p.price,currency:'NGN' as const}))
 ];
 const clean=(s:string)=>s.replace(/\b(?:faiz(?:\s+smartdata)?|tosy(?:\s+concept)?|bilal(?:sadasub)?)\b\s*[·:\-–]?\s*/gi,'').replace(/\s+/g,' ').trim();
 const unique=new Map<string,Omit<RetailPlan,'planId'>>();
 for(const row of rows){
  const r={...row,name:clean(row.name),brand:clean(row.brand)};
  if(!r.name||!r.brand||!Number.isFinite(r.price)||r.price<=0)continue;
  const key=[r.brand,r.name.toLowerCase(),r.price].join('|');
  if(!unique.has(key))unique.set(key,r);
 }
 // UI-only ordinal: cannot be used as a supplier checkout ID. Reference catalogue is read-only.
 return [...unique.values()].sort((a,b)=>a.brand.localeCompare(b.brand)||a.price-b.price||a.name.localeCompare(b.name)).map((p,i)=>({...p,planId:i+1}));
}
export function retailCableCatalog(){
 return tosyCablePlans.map((p,i)=>({planId:i+1,name:p.name,price:Math.ceil((p.cost+(p.cost<100?20:p.cost<1000?50:p.cost<5000?100:p.cost*.05))/5)*5,currency:'NGN' as const,brand:/^dstv/i.test(p.name)?'DStv':/^gotv/i.test(p.name)?'GOtv':'StarTimes'}));
}
