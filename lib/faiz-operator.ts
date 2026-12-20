// Owner-only server helpers. Never log identity or beneficiary information.
import {admin} from './nomba';
import {paystack} from './paystack-provider';
import {faizNinRequest,faizTransferRequest} from './faiz-services';
export const pilotTable='sayyeed_faiz_operator_pilots';
export const transferCeiling=10000;
export function fee(kind:'nin'|'transfer'):number|null {
 const prefix=kind==='nin'?'FAIZ_KYC_PILOT':'FAIZ_TRANSFER_PILOT';
 const value=process.env[prefix+'_FEE_KOBO'];
 if(process.env[prefix+'_ENABLED']!=='true'||!value||!/^\d{1,5}$/.test(value)||!process.env.VTU_API_KEY)return null;
 const n=Number(value);
 return n>0&&n<transferCeiling?n:null;
}
export function transferBank():string|null {
 // Restrict payout to a bank code individually confirmed with Faiz.
 const code=process.env.FAIZ_TRANSFER_PILOT_BANK_CODE;
 return code&&/^\d{3,6}$/.test(code)?code:null;
}
export async function operator(req:Request){
 if(process.env.VERCEL_ENV!=='production'||!process.env.PAYSTACK_OPERATOR_USER_ID)return null;
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token)return null;
 const db=admin();
 const {data,error}=await db.auth.getUser(token);
 const user=data?.user;
 if(error||!user||!user.email_confirmed_at||user.id!==process.env.PAYSTACK_OPERATOR_USER_ID)return null;
 return {db,uid:user.id};
}
export async function lookupQuota(db:ReturnType<typeof admin>,uid:string){
 const r=await db.rpc('sayyeed_faiz_claim_lookup',{p_user:uid});
 return !r.error&&r.data===true;
}
export async function banks(){
 const seen=new Map<string,{name:string;code:string}>();
 for(let page=1;page<=5;page++){
  const r=await paystack('/bank?'+new URLSearchParams({country:'nigeria',currency:'NGN',perPage:'100',page:String(page)}));
  if(!r.ok||!Array.isArray(r.data))throw Error('Unavailable');
  for(const b of r.data){
   if(typeof b?.code==='string'&&/^\d{3,6}$/.test(b.code)&&typeof b.name==='string'&&b.name.length<=120&&b.name.trim()&&b.active!==false&&b.is_deleted!==true&&(!b.currency||b.currency==='NGN'))seen.set(b.code,{name:b.name,code:b.code});
  }
  if(r.data.length<100)break;
 }
 if(!seen.size)throw Error('Unavailable');
 return [...seen.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
export async function resolveAccount(accountNumber:unknown,bankCode:unknown){
 if(typeof accountNumber!=='string'||!/^\d{10}$/.test(accountNumber)||typeof bankCode!=='string'||!/^\d{3,6}$/.test(bankCode))throw Error('Invalid account');
 const bank=(await banks()).find(b=>b.code===bankCode);
 if(!bank)throw Error('Invalid bank');
 const r=await paystack('/bank/resolve?'+new URLSearchParams({account_number:accountNumber,bank_code:bankCode}));
 const name=r.data?.account_name;
 if(!r.ok||r.data?.account_number!==accountNumber||typeof name!=='string'||!name.trim()||name.length>120||/[\x00-\x1f\x7f]/.test(name))throw Error('Account could not be verified');
 return {accountNumber,bankCode,bankName:bank.name,accountName:name};
}
export async function submitPilot(request:ReturnType<typeof faizNinRequest>|ReturnType<typeof faizTransferRequest>){
 const key=process.env.VTU_API_KEY;
 if(!key)throw Error('Provider unavailable');
 const r=await fetch('https://faizsmartdata.com'+request.path,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(request.body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
 const data=await r.json();
 if(!r.ok||data?.status!=='success')return {state:'review' as const,reference:null};
 if(request.path==='/api/verify/'){
  const n=data.nin_details;
  return {state:typeof n?.firstname==='string'&&n.firstname.trim()&&typeof n?.surname==='string'&&n.surname.trim()?'reported_success' as const:'review' as const,reference:null};
 }
 const ref=data.transaction_id;
 return typeof ref==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(ref)?{state:'reported_success' as const,reference:ref}:{state:'review' as const,reference:null};
}
