import {tosyDataPlans,verifiedTosy} from './tosy-catalog';
import {readPricing,dataMarkup,priceKobo} from './pricing-policy';
import {readTosyWallet} from './tosy';
import {getMelePlans} from './mele';
import type {admin} from './nomba';
export type DataSelection='1'|'2';
type Quote={sku:string;network:string;title:string;price:number;enabled:boolean};
export function dataQuotesForSelection(quotes:Quote[],_selection?:DataSelection):Quote[]{return quotes;}
export async function currentDataQuotes(_env=process.env,_now=Date.now(),_fresh=false):Promise<Quote[]>{
 return tosyDataPlans.filter(p=>verifiedTosy.has(p.id)).map(p=>({sku:'tosy-'+p.id,network:p.network,title:[p.network,p.category,p.size,p.validity].join(' · '),price:priceKobo(p.cost,1100),enabled:false}));
}
export async function dataAvailability(_db:ReturnType<typeof admin>,_fresh=true){
 const balance=await readTosyWallet(true);
 return {tosy:balance};
}
export async function publicDataOffers(db:ReturnType<typeof admin>,_selection?:DataSelection,offlineOnly=false){
 if(offlineOnly)return [];
 const policy=await readPricing(db);
 const bps=dataMarkup(policy);
 // MELE is read-only in the Sandbox preview: show its live provider catalogue,
 // but never advertise checkout as enabled until reservation and reconciliation
 // are implemented and independently verified.
 const melePreview=process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='integrate-mele-sandbox';
 if(melePreview){
  const plans=await getMelePlans();
  return plans.map(p=>({
   sku:'mele-'+p.id,network:p.network,title:[p.network,p.name,p.size,p.validity].filter(Boolean).join(' · '),
   price:priceKobo(p.priceKobo/100,bps??1100),enabled:false
  }));
 }
 return tosyDataPlans.filter(p=>verifiedTosy.has(p.id)).map(p=>({
  sku:'tosy-'+p.id,network:p.network,title:[p.network,p.category,p.size,p.validity].join(' · '),
  price:priceKobo(p.cost,bps??1100),enabled:false
 }));
}
export async function dataStoreAvailable(_db:ReturnType<typeof admin>,_selection?:{sku?:unknown;network?:unknown;amount?:unknown}){return false;}
export async function orderData(_db:ReturnType<typeof admin>,_uid:string,_digest:string,_x:any){
 // Fail closed: no ALRAHUZ fallback and no unverified TOSY purchase.
 return 'disabled';
}
