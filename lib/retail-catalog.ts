import {tosyDataPlans,tosyCablePlans} from './tosy-catalog.ts';
// Customer-facing catalogue sourced only from TOSY. The extra argument is
// accepted for backwards compatibility but deliberately ignored.
export type RetailPlan={name:string;brand:string;price:number;currency:'NGN';planId:number};
export function mergeDataCatalog(_extra:readonly unknown[]=[],_selection:'1'|'2'|'both'='both'):RetailPlan[]{
 return tosyDataPlans.map(p=>({
  name:[p.network==='T2'?'9mobile':p.network,p.category,p.size,p.validity].join(' · '),
  brand:p.network==='T2'?'9MOBILE':p.network,price:p.price,currency:'NGN' as const,planId:p.id
 })).filter(p=>p.name&&p.brand&&Number.isFinite(p.price)&&p.price>0);
}
export function retailCableCatalog(){
 return tosyCablePlans.map(p=>({planId:p.id,name:p.name,price:Math.ceil((p.cost+(p.cost<100?20:p.cost<1000?50:p.cost<5000?100:p.cost*.05))/5)*5,currency:'NGN' as const,brand:/^dstv/i.test(p.name)?'DStv':/^gotv/i.test(p.name)?'GOtv':'StarTimes'}));
}
