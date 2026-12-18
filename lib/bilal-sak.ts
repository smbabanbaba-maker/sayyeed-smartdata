// Bilal live SAK checkout. No automatic retry on an ambiguous provider response.
export const sakTypes=['smile','alpha','kirani'] as const;
export type SakType=typeof sakTypes[number];
export const isSak=(s:unknown):s is SakType=>typeof s==='string'&&sakTypes.includes(s as SakType);
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const n=(v:unknown)=>typeof v==='number'||(typeof v==='string'&&v.trim())?Number(v):NaN;
export const sakRetail=(v:number)=>Math.ceil((v+(v<100?20:v<1000?50:v<5000?100:v*.05))/5)*5;
export function sakItems(body:unknown){
 if(!obj(body)||body.status!=='success'||!Array.isArray(body.data))return [];
 return body.data.flatMap(p=>{
  if(!obj(p)||p.active===false||p.disabled===true||p.is_active===false)return [];
  const id=n(p.id),cost=n(p.price),charge=n(p.charge_amount);
  if(!Number.isSafeInteger(id)||id<=0||!Number.isFinite(cost)||cost<=0||cost>10000000||typeof p.plan_name!=='string'||!p.plan_name.trim()||(Number.isFinite(charge)&&charge>cost))return [];
  return [{planId:id,name:p.plan_name.slice(0,200),price:sakRetail(cost),currency:'NGN' as const}];
 });
}
export function sakAllowed(uid:string){
 const key=process.env.BILAL_API_KEY?.trim();
 return process.env.VERCEL_ENV==='production'&&!!key&&!key.startsWith('sk_test_')&&!!process.env.NOMBA_TEST_OPERATOR_USER_ID&&uid===process.env.NOMBA_TEST_OPERATOR_USER_ID;
}
export function validSakAccount(service:SakType,account:unknown,accountType:unknown):account is string{
 if(typeof account!=='string')return false;
 if(service==='smile'&&accountType==='AccountNumber')return /^[0-9]{6,16}$/.test(account);
 return accountType==='PhoneNumber'&&/^0[789]\d{9}$/.test(account);
}
export async function sakQuote(service:SakType,plan:number){
 const key=process.env.BILAL_API_KEY?.trim();
 if(!key||key.startsWith('sk_test_'))throw Error('Provider unavailable');
 const res=await fetch('https://bilalsadasub.com/api/sak/plans?type='+service,{headers:{Authorization:'Token '+key,Accept:'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error('Provider unavailable');
 return sakItems(await res.json()).find(p=>p.planId===plan);
}
export async function submitSak(service:SakType,plan:number,account:string,accountType:string,ref:string){
 const key=process.env.BILAL_API_KEY?.trim();
 if(!key||key.startsWith('sk_test_'))throw Error('Provider unavailable');
 const form=new URLSearchParams({plan_id:String(plan),account,token:key,'request-id':ref});
 if(service==='smile')form.set('account_type',accountType);
 const pin=process.env.BILAL_TRANSACTION_PIN;
 if(pin&&/^\d{4}$/.test(pin))form.set('pin',pin);
 const res=await fetch('https://bilalsadasub.com/api/sak',{method:'POST',headers:{Authorization:'Token '+key,Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:form,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 const data:unknown=await res.json().catch(()=>null);
 const receipt=obj(data)&&obj(data.data)?data.data:data;
 const t=obj(receipt)?receipt.transid:undefined;
 const transid=typeof t==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(t)?t:null;
 return {transid,confirmed:res.ok&&obj(data)&&data.status==='success'&&!!transid};
}
