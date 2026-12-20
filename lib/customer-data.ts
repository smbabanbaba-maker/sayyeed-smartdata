import {merchantOffer,merchantRequest,merchantSend,offerId} from './faiz-merchant';
import type {admin} from './nomba';

export const CUSTOMER_DATA_PLAN=213;
export const CUSTOMER_DATA_PRICE=165;
export const CUSTOMER_DATA_SKU='MTN-75MB-1D';
export const CUSTOMER_DATA_TITLE='MTN 75 MB · 1 day';
export function customerDataOffer(env=process.env,now=Date.now()){
 if(env.CUSTOMER_DATA_LAUNCH_DISABLED==='true')return null;
 const o=merchantOffer('data',env,now);
 return o?.planId===CUSTOMER_DATA_PLAN&&o.amountKobo===8500&&o.feeKobo===0?o:null;
}
export async function customerDataAvailable(db:ReturnType<typeof admin>){
 if(!customerDataOffer())return false;
 const r=await db.rpc('sayyeed_first_data_available');
 return !r.error&&r.data===true;
}
export function validCustomerData(x:any){
 return x?.customerData===true&&x.acceptPilot===true&&x.service==='Data'&&x.sku===CUSTOMER_DATA_SKU&&x.network==='MTN'&&x.plan===CUSTOMER_DATA_PLAN&&x.amount===CUSTOMER_DATA_PRICE&&typeof x.phone==='string'&&/^0[789]\d{9}$/.test(x.phone)&&typeof x.ref==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x.ref);
}
export async function purchaseCustomerData(db:ReturnType<typeof admin>,uid:string,digest:string,x:any){
 if(!validCustomerData(x))return 'invalid';
 const o=customerDataOffer();
 if(!o)return 'disabled';
 // The reserve atomically locks the launch slot and debits the customer's wallet.
 const hold=await db.rpc('sayyeed_first_data_reserve',{u:uid,r:x.ref,d:digest,p:x.phone});
 if(hold.error)return 'unavailable';
 if(hold.data!=='reserved')return hold.data;
 let outcome:Awaited<ReturnType<typeof merchantSend>>={state:'review',reference:null};
 try{
  const request=merchantRequest(o,{consent:true,offerId:offerId(o),amountKobo:o.amountKobo,feeKobo:o.feeKobo,phone:x.phone});
  outcome=await merchantSend(o,request);
 }catch{/* response uncertain; never repeat or refund automatically */}
 await db.rpc('sayyeed_first_data_record',{r:x.ref,t:outcome.reference,s:outcome.state});
 return 'pending';
}
