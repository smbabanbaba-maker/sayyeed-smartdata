// Internal server-side adapter. No public purchasing endpoint is exposed.
import 'server-only';

export const bilalNetworks={MTN:1,AIRTEL:2,GLO:3,T2:4,VITEL:5} as const;
export type BilalNetwork=keyof typeof bilalNetworks;
export type BilalResult={state:'success'|'pending'|'fail'|'unknown';requestId:string};

export async function vendBilalData(input:{network:BilalNetwork;planId:number;mobileNumber:string;requestId:string}):Promise<BilalResult>{
  const network=bilalNetworks[input.network];
  const phone=input.mobileNumber.trim().replace(/^\+?234/,'234').replace(/^0/,'234');
  if(!Object.prototype.hasOwnProperty.call(bilalNetworks,input.network)||!Number.isSafeInteger(input.planId)||input.planId<=0||!/^234[789][0-9]{9}$/.test(phone)||!/^[A-Za-z0-9_-]{8,80}$/.test(input.requestId)) throw new Error('Invalid purchase input');
  const key=process.env.BILAL_API_KEY;
  const base=process.env.BILAL_API_BASE_URL;
  if(!key||!base) throw new Error('Bilal configuration missing');
  const url=new URL(base);
  if(url.origin!=='https://bilalsadasub.com'||url.username||url.password) throw new Error('Unexpected Bilal host');
  const result=(state:BilalResult['state']):BilalResult=>({state,requestId:input.requestId});
  try{
    const res=await fetch(new URL('/api/data',url),{
      method:'POST',headers:{Authorization:'Token '+key,'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify({network,phone,data_plan:input.planId,'request-id':input.requestId}),
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)
    });
    const body:unknown=await res.json();
    if(!body||typeof body!=='object'||!('status' in body))return result('unknown');
    if(res.ok&&body.status==='success')return result('success');
    if(res.ok&&body.status==='pending')return result('pending');
    // Treat failures as requiring reconciliation before refunding the local wallet.
    if(res.ok&&body.status==='fail')return result('fail');
    return result('unknown');
  }catch{return result('unknown')}
}
// Caller must persist a unique requestId before sending and reuse it on retries.
// Never switch providers for a pending or unknown order. Verify before refund.
