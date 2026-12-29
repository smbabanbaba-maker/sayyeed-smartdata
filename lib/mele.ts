const BASE='https://api.meledata.ng/api/v1/developer';
type Obj=Record<string,unknown>;
const obj=(v:unknown):v is Obj=>!!v&&typeof v==='object'&&!Array.isArray(v);
const key=()=>process.env.MELE_API_KEY?.trim()||'';
function headers(){const k=key();if(!k)throw new Error('MELE_NOT_CONFIGURED');return {Authorization:'Token '+k,Accept:'application/json','Content-Type':'application/json'};}
async function read(path:string){
 const r=await fetch(BASE+path,{method:'GET',headers:headers(),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 const raw=await r.text();let body:unknown=null;
 try{body=raw?JSON.parse(raw):null}catch{throw new Error('MELE_INVALID_JSON');}
 if(!r.ok)throw new Error('MELE_HTTP_'+r.status);
 return body;
}
export type MelePlan={id:number;code:string|null;network:string;name:string;size:string;validity:string;priceKobo:number};
const nairaKobo=(v:unknown)=>{if(typeof v!=='number'&&typeof v!=='string')return null;const s=String(v).trim();if(!/^\d+(?:\.\d{1,2})?$/.test(s))return null;const n=Number(s)*100;return Number.isSafeInteger(Math.round(n))&&Math.abs(n-Math.round(n))<1e-5?Math.round(n):null;};
function rows(body:unknown):unknown[]{if(Array.isArray(body))return body;if(obj(body)){if(Array.isArray(body.data))return body.data;if(Array.isArray(body.plans))return body.plans;if(obj(body.data)&&Array.isArray(body.data.plans))return body.data.plans;}return [];}
export async function getMelePlans():Promise<MelePlan[]>{
 const body=await read('/data/plans');
 return rows(body).flatMap((v)=>{
  if(!obj(v))return [];
  const id=Number(v.plan_id??v.id),network=String(v.network??'').trim().toUpperCase();
  const price=nairaKobo(v.price),name=String(v.plan_name??v.name??'').trim();
  if(!Number.isSafeInteger(id)||id<=0||!['MTN','AIRTEL','GLO','9MOBILE'].includes(network)||price===null||!name)return [];
  return [{id,code:typeof v.plan_code==='string'?v.plan_code:null,network,name,size:String(v.data_size??''),validity:String(v.validity??''),priceKobo:price}];
 }).sort((a,b)=>a.network.localeCompare(b.network)||a.priceKobo-b.priceKobo);
}
export async function getMeleWallet():Promise<unknown>{return read('/wallet');}
export async function getMeleTransaction(ref:string):Promise<unknown>{
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(ref))throw new Error('MELE_INVALID_REFERENCE');
 return read('/transaction/status?ref='+encodeURIComponent(ref));
}
export const meleConfigured=()=>!!key();
