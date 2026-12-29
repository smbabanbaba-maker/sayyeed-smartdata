import {operator} from '../../../../lib/faiz-operator';
import {getMelePlans,getMeleWallet,meleConfigured} from '../../../../lib/mele';
export const dynamic='force-dynamic';
export const maxDuration=25;
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function GET(req:Request){
 const auth=await operator(req);if(!auth)return reply({error:'Not authorized'},403);
 if(!meleConfigured())return reply({state:'not_configured',provider:'mele',purchase_performed:false,wallet_changed:false},503);
 try{
  const [plans,wallet]=await Promise.all([getMelePlans(),getMeleWallet()]);
  return reply({state:plans.length?'catalog_ready':'catalog_empty',provider:'mele',plan_count:plans.length,networks:[...new Set(plans.map(p=>p.network))],plans:plans.map(p=>({...p,price:p.priceKobo/100})),wallet,purchase_performed:false,wallet_changed:false});
 }catch(e){
  const code=e instanceof Error?e.message:'MELE_UNKNOWN';
  return reply({state:'provider_unavailable',provider:'mele',error:code,purchase_performed:false,wallet_changed:false},503);
 }
}
