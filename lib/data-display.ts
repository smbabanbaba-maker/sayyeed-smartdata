import {dataProductKey} from './data-product.ts';
export type PublicDataOffer={sku:string;network:string;title:string;price:number;enabled:boolean};
export type ListedDataPlan={planId:number;brand:string;name:string;price:number;currency:string};
export type DataOption={id:string;sku?:string;network:string;title:string;price:number;enabled:boolean};
const clean=(s:string)=>s.replace(/\b(?:faiz(?:\s+smartdata)?|tosy(?:\s+concept)?|bilal(?:sadasub)?)\b\s*[·:\-–]?\s*/gi,'').replace(/\s+/g,' ').trim();
const net=(n:string)=>n.toUpperCase()==='T2'?'9MOBILE':n.toUpperCase();
const key=(p:DataOption)=>dataProductKey(p.network,p.title)||[p.network,p.title.toUpperCase(),p.price].join('|');
const valid=(p:DataOption)=>!!p.network&&!!p.title&&Number.isFinite(p.price)&&p.price>0;
// Checkout quotes are authoritative. Reference rows are never assigned a
// checkout SKU or marked enabled. Merge only exact or explicitly equivalent products.
export function combineDataOptions(offers:readonly PublicDataOffer[],listed:readonly ListedDataPlan[]):DataOption[]{
 const unique=new Map<string,DataOption>();
 for(const o of offers){
  if(!o||typeof o.sku!=='string'||!o.sku||typeof o.network!=='string'||typeof o.title!=='string')continue;
  const p={id:o.sku,sku:o.sku,network:net(o.network),title:clean(o.title),price:o.price,enabled:o.enabled===true};
  if(!valid(p))continue;
  const k=key(p),prior=unique.get(k);
  if(!prior||(p.enabled&&!prior.enabled)||(p.enabled===prior.enabled&&p.price<prior.price))unique.set(k,p);
 }
 for(const o of listed){
  if(!o||typeof o.brand!=='string'||typeof o.name!=='string'||!Number.isSafeInteger(o.planId))continue;
  const p={id:'listed-'+o.planId,network:net(o.brand),title:clean(o.name),price:o.price,enabled:false};
  if(!valid(p))continue;
  const k=key(p);
  if(!unique.has(k))unique.set(k,p);
 }
 return [...unique.values()].sort((a,b)=>Number(b.enabled)-Number(a.enabled)||a.price-b.price||a.title.localeCompare(b.title));
}
