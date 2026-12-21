import {operator,fee,transferBank} from '../../../../lib/faiz-operator';
import {currentDataQuotes,dataAvailability} from '../../../../lib/data-store';
import {fundingEnabled,depositPolicy} from '../../../../lib/paystack';
import {supplierGet} from '../../../../lib/alrahuz-catalog';
import {alrahuzDataOffers} from '../../../../lib/alrahuz-data';
import {alrahuzCapacity} from '../../../../lib/alrahuz-checkout';
import {readTosyWallet} from '../../../../lib/tosy';
import {parseFaizDataConfig} from '../../../../lib/faiz-data';
export const dynamic='force-dynamic';
export const maxDuration=45;
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function GET(req:Request){
 try{
  const auth=await operator(req);if(!auth)return reply({error:'Not authorized.'},403);
  const db=auth.db;
  // Read-only bounded summary. No names, emails, identity numbers or bank
  // account numbers are returned. Totals are for the latest 100 records only.
  const [orders,deposits,accounts,pending,review,quotes,capacity,arWallet,arCapacity,arData,tosyWallet]=await Promise.all([
   db.from('sayyeed_orders').select('ref,service,state,cost,created_at,sayyeed_data_orders(supplier_cost,checked_at),sayyeed_alrahuz_orders(supplier_cost,checked_at)',{count:'exact'}).order('created_at',{ascending:false}).limit(100),
   db.from('sayyeed_paystack_deposits').select('gross_kobo,fee_kobo,credit_kobo,state,created_at',{count:'exact'}).order('created_at',{ascending:false}).limit(100),
   db.from('sayyeed_paystack_accounts').select('user_id',{count:'exact',head:true}).eq('state','ready'),
   db.from('sayyeed_orders').select('ref',{count:'exact',head:true}).eq('state','pending'),
   db.from('sayyeed_paystack_deposits').select('transaction_id',{count:'exact',head:true}).eq('state','review'),
   currentDataQuotes(),dataAvailability(db),supplierGet('wallet-balance/').catch(()=>null),alrahuzCapacity(db,false),alrahuzDataOffers(db).catch(()=>[]),readTosyWallet()
  ]);
  if([orders,deposits,accounts,pending,review].some(r=>r.error))return reply({error:'Overview temporarily unavailable.'},503);
  const sum=(values:unknown[])=>values.reduce<number>((total,v)=>{const n=Number(v);if(!Number.isSafeInteger(n)||!Number.isSafeInteger(total+n))throw Error('Invalid total');return total+n;},0);
  const successful=orders.data!.filter(o=>o.state==='success');
  const tracked=successful.flatMap(o=>{const d=Array.isArray(o.sayyeed_data_orders)?o.sayyeed_data_orders[0]:o.sayyeed_data_orders;const a=Array.isArray(o.sayyeed_alrahuz_orders)?o.sayyeed_alrahuz_orders[0]:o.sayyeed_alrahuz_orders;const receipt=d?.checked_at?d:a;return receipt?.checked_at?[{cost:o.cost,supplier:receipt.supplier_cost}]:[];});
  const arBalance=arWallet&&arWallet.currency==='NGN'&&Number.isFinite(Number(arWallet.balance))&&Number(arWallet.balance)>=0?Math.round(Number(arWallet.balance)*100):null;
  const credited=deposits.data!.filter(d=>d.state==='credited');
  return reply({
   updatedAt:new Date().toISOString(),
   accounts:accounts.count,pending:pending.count,depositReview:review.count,orderCount:orders.count,depositCount:deposits.count,
   recent:{orders:orders.data!.length,deposits:deposits.data!.length,success:successful.length,revenue:sum(successful.map(o=>o.cost)),tracked:tracked.length,quotedMargin:sum(tracked.map(t=>Number(t.cost)-Number(t.supplier))),credited:sum(credited.map(d=>d.credit_kobo)),fees:sum(credited.map(d=>d.fee_kobo))},
   recentOrders:orders.data!.slice(0,10).map(o=>({ref:o.ref,service:o.service,state:o.state,cost:o.cost,createdAt:o.created_at})),
   recentDeposits:deposits.data!.slice(0,10).map(d=>({state:d.state,gross:d.gross_kobo,fee:d.fee_kobo,credit:d.credit_kobo,createdAt:d.created_at})),
   funding:{operator:fundingEnabled(auth.uid),public:process.env.PAYSTACK_IDENTITY_MODE==='basic-approved'&&process.env.PAYSTACK_PUBLIC_FUNDING_ENABLED==='true'&&fundingEnabled(auth.uid),policy:depositPolicy(auth.uid)},
   providers:[{name:'Tosy',balance:tosyWallet,available:capacity.tosy},{name:'Alrahuz',balance:arBalance,available:arCapacity}],
   data:[...(['tosy'] as const).map(processor=>({processor,offers:quotes.filter(q=>q.processor===processor).length,available:quotes.filter(q=>q.processor===processor&&Math.round(q.cost*100)<=capacity[processor]).length,ceiling:capacity[processor],automaticPriceConfigured:!!parseFaizDataConfig(processor==='tosy'?process.env.TOSY_CATALOG_CONFIG:process.env.FAIZ_CATALOG_CONFIG)})),{processor:'alrahuz',offers:arData.length,available:arData.filter(p=>p.enabled).length,ceiling:arCapacity,automaticPriceConfigured:!!process.env.ALRAHUZ_API_KEY}],
   pilots:{kyc:fee('nin')!==null,transfer:fee('transfer')!==null&&!!transferBank()}
  });
 }catch{return reply({error:'Overview temporarily unavailable.'},503)}
}
