// Server-only FAIZ adapter. Do not expose a vending route until authenticated
// wallet debit, durable order creation and reconciliation are implemented.
import 'server-only';

export const faizMtnCatalog = [
  {planId:148,name:'MTN SME 1GB',validity:'30 days',costNgn:550},
  {planId:149,name:'MTN Gifting 75MB',validity:'1 day',costNgn:90},
  {planId:151,name:'MTN 2.5GB Daily',validity:'1 day',costNgn:748},
  {planId:152,name:'MTN 110MB Daily',validity:'1 day',costNgn:99},
  {planId:153,name:'MTN 200MB Social',validity:'1 day',costNgn:120},
  {planId:154,name:'MTN 230MB',validity:'1 day',costNgn:198},
] as const;
// Snapshot from provider dashboard; confirm prices and network ID before enabling.
export type VendResult =
  | {state:'provider_success'; reference:string}
  | {state:'unknown'; reason:string};

export async function vendFaizData(input:{networkId:number;planId:number;mobileNumber:string}):Promise<VendResult>{
  if(!Number.isSafeInteger(input.networkId)||input.networkId<=0 ||
     !Number.isSafeInteger(input.planId)||input.planId<=0 ||
     !/^0[0-9]{10}$/.test(input.mobileNumber)) throw new Error('Invalid data request');
  const key=process.env.VTU_API_KEY;
  const base=process.env.VTU_API_BASE_URL;
  if(!key||!base) throw new Error('FAIZ configuration missing');
  const url=new URL(base);
  if(url.origin!=='https://faizsmartdata.com'||url.username||url.password) throw new Error('Unexpected FAIZ host');
  // No automatic retries: a timed-out request may already have delivered data.
  try {
    const response=await fetch(new URL('/api/data/',url),{
      method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify({network:input.networkId,plan:input.planId,mobile_number:input.mobileNumber}),
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)
    });
    const body:unknown=await response.json();
    if(response.ok && body && typeof body==='object' && 'status' in body && body.status==='success' &&
      'reference' in body && typeof body.reference==='string' && body.reference.trim()){
      return {state:'provider_success',reference:body.reference};
    }
    // Provider error semantics and verification endpoint not yet documented.
    // Never automatically refund or retry an ambiguous outcome.
    return {state:'unknown',reason:'Provider outcome requires reconciliation'};
  } catch {
    return {state:'unknown',reason:'Provider response unavailable; reconcile before retry'};
  }
}
