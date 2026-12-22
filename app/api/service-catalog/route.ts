import {readPricing,markup,isOpen,pricingTitle} from '../../../lib/pricing-policy';
import {NextResponse} from 'next/server';
import {fixedService,fixedCatalog} from '../../../lib/alrahuz-fixed';
import {airtimeCatalog} from '../../../lib/alrahuz-airtime';
import {alrahuzDataQuotes} from '../../../lib/alrahuz-data';
import {admin} from '../../../lib/nomba';
import {alrahuzCapacity,directService,publicAlrahuzItem} from '../../../lib/alrahuz-checkout';
import {loadAlrahuzCatalog} from '../../../lib/alrahuz-catalog';
import {providerFor} from '../../../lib/service-providers';
import {mergeDataCatalog,retailCableCatalog} from '../../../lib/retail-catalog';
import {tosyDiscos,tosyNetworks} from '../../../lib/tosy-catalog';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
// Provider IDs and wholesale pricing stay on the server. The reference list
// cannot submit an order: checkout always requires a current signed quote.
export async function GET(req:Request){
 const service=new URL(req.url).searchParams.get('service')||'';
 if(service==='data2'||service==='faizdata')return reply({available:false,items:[],purchasable:false,message:'Use the unified Data catalog.'},410);
 const provider=providerFor(service);
 if(!provider)return reply({available:false,items:[],purchasable:false,message:'Unknown service'},400);
 if(service==='airtime'){
  try{const q=new URL(req.url).searchParams;return reply(await airtimeCatalog(admin(),q.get('network'),Number(q.get('face'))));}
  catch{return reply({available:false,items:[],purchasable:false,message:'Prices temporarily unavailable'},503);}
 }
 if(fixedService(service)){
  try{return reply(await fixedCatalog(admin(),service))}catch{return reply({available:false,items:[],purchasable:false,message:'Prices temporarily unavailable'},503)}
 }
 if(provider==='alrahuz'){
  try{const policy=await readPricing(admin()),title=pricingTitle[service];if(service==='offline'&&(!isOpen(policy,'Data')||!isOpen(policy,'Data · Alrahuz')||process.env.ALRAHUZ_DATA_CHECKOUT_DISABLED==='true'))return reply({available:false,items:[],sandbox:false,purchasable:false,live:true});const c=await loadAlrahuzCatalog(service,new URL(req.url).searchParams);const capacity=directService(service)?await alrahuzCapacity(admin()):0;const items=c.items.map(p=>publicAlrahuzItem(service,p,capacity,markup(policy,title)??500,isOpen(policy,title)));return reply({...c,items,available:items.length>0,sandbox:false,purchasable:items.some(p=>p.enabled),priceType:service==='airtimecash'?'conversion-rate':'retail'});}
  catch{return reply({available:false,items:[],purchasable:false,message:'Prices temporarily unavailable'},503);}
 }
 if(provider!=='tosy')return reply({available:false,items:[],purchasable:false,message:'Coming soon'},503);
 if(service==='data'){
  const base=mergeDataCatalog([],'1').filter(p=>!p.name.includes('Validity unconfirmed'));
  const policy=await readPricing(admin());const extra=isOpen(policy,'Data')&&isOpen(policy,'Data · Alrahuz')&&process.env.ALRAHUZ_DATA_CHECKOUT_DISABLED!=='true'?await alrahuzDataQuotes(false,markup(policy,'Data · Alrahuz')??markup(policy,'Data')??500).catch(()=>[]):[];
  const items=[...base,...extra.map(p=>({name:p.title,brand:p.network,price:p.price,currency:'NGN',planId:0}))].map((p,i)=>({...p,planId:i+1}));
  return reply({available:items.length>0,items,sandbox:false,purchasable:false,live:false,asOf:'2026-12-21'});
 }
 if(service==='cable')return reply({available:true,items:retailCableCatalog(),sandbox:false,purchasable:false,live:false,asOf:'2026-12-21'});
 // Meter and airtime amounts are customer-selected; no invented fixed prices.
 const options=service==='electricity'?tosyDiscos.map(d=>d.name):service==='airtime'?Object.keys(tosyNetworks).filter(n=>n!=='SMILE').map(n=>n==='T2'?'9MOBILE':n):service==='validation'?['Meter validation','TV smartcard validation']:[];
 return reply({available:options.length>0,items:[],options,sandbox:false,purchasable:false,message:'Payments temporarily unavailable; verification required.'});
}
