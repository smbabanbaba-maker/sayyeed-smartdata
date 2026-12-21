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
  const prior=unique.get(k);
  if(!prior||(!prior.enabled&&!prior.sku&&p.price<prior.price))unique.set(k,p);
 }
 return [...unique.values()].sort((a,b)=>a.price-b.price||a.title.localeCompare(b.title));
}

// Display presentation only: preserve the exact quote title and SKU for checkout.
// Do not manufacture a bundle size, validity, discount or cashback from a name.
export function describeDataPlan(title:string,network:string){
 const parts=title.split(/\s*·\s*/);
 const tail=parts.length>1?parts.pop()!:'';
 const validity=tail||'Validity unconfirmed';
 const body=parts.join(' ').replace(/^(?:MTN|AIRTEL|GLO|9MOBILE|T2)\s+/i,'').trim();
 const match=body.match(/(\d+(?:\.\d+)?)\s*(GB|MB|TB)\b/i);
 if(!match)return {size:body||network,unit:'',validity,detail:''};
 const size=String(Number(match[1]));
 const unit=match[2].toUpperCase();
 // Keep the actual category, bonus data, call minutes and restrictions visible.
 const detail=(body.slice(0,match.index)+body.slice((match.index||0)+match[0].length)).replace(/\s+/g,' ').trim();
 return {size,unit,validity,detail};
}
