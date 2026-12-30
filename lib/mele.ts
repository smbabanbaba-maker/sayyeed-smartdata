const BASE='https://api.meledata.ng/api/v1/developer';
type Obj=Record<string,unknown>;
const obj=(v:unknown):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v);
const key=()=>process.env.MELE_API_KEY?.trim()||'';
function headers(){const k=key();if(!k)throw new Error('MELE_NOT_CONFIGURED');return {Authorization:'Bearer '+k,Accept:'application/json','Content-Type':'application/json'};}
async function request(path:string,method:'GET'|'POST'='GET',body?:unknown){
 const r=await fetch(BASE+path,{method,headers:headers(),...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 const raw=await r.text();let parsed:unknown=null;
 try{parsed=raw?JSON.parse(raw):null}catch{throw new Error('MELE_INVALID_JSON');}
 if(!r.ok)throw new Error('MELE_HTTP_'+r.status);
 if(!obj(parsed))throw new Error('MELE_INVALID_RESPONSE');
 return parsed;
}
export type MelePlan={id:number;code:string|null;network:string;name:string;size:string;validity:string;priceKobo:number};
const nairaKobo=(v:unknown)=>{if(typeof v!=='number'&&typeof v!=='string')return null;const s=String(v).trim();if(!/^\d+(?:\.\d{1,2})?$/.test(s))return null;const n=Number(s)*100;return Number.isSafeInteger(Math.round(n))&&Math.abs(n-Math.round(n))<1e-5?Math.round(n):null;};
function rows(body:unknown):unknown[]{if(Array.isArray(body))return body;if(obj(body)){if(Array.isArray(body.data))return body.data;if(Array.isArray(body.plans))return body.plans;if(obj(body.data)&&Array.isArray(body.data.plans))return body.data.plans;}return [];}
export async function getMelePlans():Promise<MelePlan[]>{
 const body=await request('/data/plans');
 return rows(body).flatMap((v)=>{
  if(!obj(v))return [];
  const id=Number(v.plan_id??v.id),network=String(v.network??'').trim().toUpperCase();
  const price=nairaKobo(v.price),name=String(v.plan_name??v.name??'').trim();
  if(!Number.isSafeInteger(id)||id<=0||!['MTN','AIRTEL','GLO','9MOBILE'].includes(network)||price===null||!name)return [];
  return [{id,code:typeof v.plan_code==='string'?v.plan_code:null,network,name,size:String(v.data_size??''),validity:String(v.validity??''),priceKobo:price}];
 }).sort((a,b)=>a.network.localeCompare(b.network)||a.priceKobo-b.priceKobo);
}
export async function getMeleWallet():Promise<unknown>{return request('/user');}
export type MeleState='delivered'|'failed'|'pending'|'unknown';
export function normalizeMeleState(value:unknown):MeleState{
 if(typeof value!=='string')return 'unknown';
 const s=value.trim().toLowerCase();
 if(['delivered','success','successful','completed','complete'].includes(s))return 'delivered';
 if(['failed','fail','failure','rejected','refunded'].includes(s))return 'failed';
 if(['pending','processing','queued','initiated'].includes(s))return 'pending';
 return 'unknown';
}
export type MeleTransaction={reference:string|null;status:MeleState;network:string|null;phone:string|null;amountKobo:number|null;plan:string|null};
function transaction(body:unknown):MeleTransaction{
 const outer=obj(body)?body:{};
 const row=obj(outer.data)?outer.data:outer;
 const ref=row.reference??row.ref??null;
 const network=typeof row.network==='string'?row.network.toUpperCase():null;
 const phone=row.mobile_number??row.phone_number??row.phone;
 return {
  reference:typeof ref==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(ref)?ref:null,
  status:normalizeMeleState(row.status),
  network,
  phone:typeof phone==='string'&&/^0[789]\d{9}$/.test(phone)?phone:null,
  amountKobo:nairaKobo(row.amount_charged??row.amount),
  plan:typeof row.plan==='string'||typeof row.plan==='number'?String(row.plan):null
 };
}
export async function submitMeleData(input:{network:string;phone:string;planId:number;requestId:string}):Promise<MeleTransaction>{
 const network=input.network.toUpperCase();
 if(!['MTN','AIRTEL','GLO','9MOBILE'].includes(network)||!/^0[789]\d{9}$/.test(input.phone)||!Number.isSafeInteger(input.planId)||input.planId<=0||!/^[A-Za-z0-9_-]{1,128}$/.test(input.requestId))throw new Error('MELE_INVALID_PURCHASE');
 const body=await request('/data','POST',{network,phone:input.phone,plan:input.planId,'request-id':input.requestId});
 const result=transaction(body);
 if(outerFailed(body))throw new Error('MELE_PROVIDER_REJECTED');
 return result;
}
function outerFailed(body:unknown){return obj(body)&&(body.success===false||body.status==='error'||body.status===false);}
export async function getMeleTransaction(ref:string):Promise<MeleTransaction>{
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(ref))throw new Error('MELE_INVALID_REFERENCE');
 return transaction(await request('/transaction/status?ref='+encodeURIComponent(ref)));
}
export const meleConfigured=()=>!!key();
