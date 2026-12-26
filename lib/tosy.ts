// Tosy official public Postman reference:
// https://documenter.getpostman.com/view/14036001/VUqrNGmA
// No response schema or provider idempotency is documented. Purchase builders are
// prepared but must NOT be called until wallet reconciliation is verified.
import {tosyNetworks,tosyDataPlans,tosyCableNetworks,tosyCablePlans,tosyDiscos} from './tosy-catalog.ts';
const HOST='https://tosyconcept.com';
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const phoneOK=(s:string)=>/^0[789]\d{9}$/.test(s);
const safeAmount=(n:number)=>Number.isSafeInteger(n)&&n>=50&&n<=50000;
const digits=(s:string)=>/^\d{6,20}$/.test(s);
const networkId=(n:string)=>Object.hasOwn(tosyNetworks,n)?tosyNetworks[n as keyof typeof tosyNetworks]:undefined;
export function tosyDataRequest(network:string,mobile:string,planId:number,ported:boolean) {
 const id=networkId(network);
 if(!id||!phoneOK(mobile)||!tosyDataPlans.some(p=>p.id===planId&&p.network===network)||typeof ported!=='boolean')throw Error('Invalid data request');
 return {path:'/api/data/',method:'POST' as const,body:{network:id,mobile_number:mobile,plan:planId,Ported_number:ported}};
}
export function tosyAirtimeRequest(network:string,mobile:string,amount:number,ported:boolean) {
 const id=networkId(network);
 if(!id||id===5||!phoneOK(mobile)||!safeAmount(amount)||typeof ported!=='boolean')throw Error('Invalid airtime request');
 return {path:'/api/topup/',method:'POST' as const,body:{network:id,amount,mobile_number:mobile,Ported_number:ported,airtime_type:'VTU'}};
}
export function tosyElectricityRequest(disco:number,meter:string,amount:number,type:1|2) {
 if(!tosyDiscos.some(d=>d.id===disco)||!digits(meter)||!safeAmount(amount)||![1,2].includes(type))throw Error('Invalid meter payment');
 return {path:'/api/billpayment/',method:'POST' as const,body:{disco_name:disco,amount,meter_number:meter,MeterType:type}};
}
export function tosyCableRequest(cable:string,plan:number,smartcard:string) {
 const id=Object.hasOwn(tosyCableNetworks,cable)?tosyCableNetworks[cable as keyof typeof tosyCableNetworks]:undefined;
 const p=tosyCablePlans.find(x=>x.id===plan);
 const name=p?.name.toUpperCase()||'';
 // Only unambiguous named cable packages can be mapped for now.
 if(!id||!p||!digits(smartcard)||!name.startsWith(cable))throw Error('Invalid cable purchase');
 return {path:'/api/cablesub/',method:'POST' as const,body:{cablename:id,cableplan:plan,smart_card_number:smartcard}};
}
export function tosyQueryPath(service:'data'|'cable'|'electricity',id:number) {
 if(!Number.isSafeInteger(id)||id<=0)throw Error('Invalid order ID');
 return ({data:'/api/data/',cable:'/api/cablesub/',electricity:'/api/billpayment/'} as const)[service]+id;
}
export function tosySmartcardValidation(cable:string,smartcard:string) {
 if(!Object.hasOwn(tosyCableNetworks,cable)||!digits(smartcard))throw Error('Invalid smartcard');
 const q=new URLSearchParams({smart_card_number:smartcard,cablename:cable});
 return {path:'/ajax/validate_iuc?'+q.toString(),method:'GET' as const};
}
export function tosyMeterValidation(disco:number,meter:string,type:'Prepaid'|'Postpaid') {
 const company=tosyDiscos.find(d=>d.id===disco);
 if(!company||!digits(meter)||!['Prepaid','Postpaid'].includes(type))throw Error('Invalid meter');
 const q=new URLSearchParams({meternumber:meter,disconame:company.name,mtype:type});
 return {path:'/ajax/validate_meter_number?'+q.toString(),method:'GET' as const};
}
// Airtime requery in the vendor docs points to the DATA route; don't guess.
export async function checkTosyConnection() {
 const key=process.env.TOSY_API_KEY;
 if(!key)return {configured:false,authenticated:false};
 try {
  const r=await fetch(HOST+'/api/user/',{headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!r.ok)return {configured:true,authenticated:false,http:r.status};
  const body:unknown=await r.json();
  return {configured:true,authenticated:object(body)&&!('error' in body),http:r.status};
 }catch{return {configured:true,authenticated:false}}
}

// One controlled production pilot: no generic customer checkout and no fallback/retry.
export const TOSY_PILOT_PLAN_ID=208;
export const TOSY_PILOT_RETAIL=218;
export function tosyPilotAllowed(userId:string) {
 return false; // Replaced by the tracked customer data checkout.
}
export async function submitTosyPilot(phone:string,ported:boolean) {return submitTosyData('MTN',phone,TOSY_PILOT_PLAN_ID,ported)}
export async function submitTosyData(network:string,phone:string,planId:number,ported:boolean) {
 const req=tosyDataRequest(network,phone,planId,ported);
 const key=process.env.TOSY_API_KEY;
 if(!key)throw Error('TOSY_API_KEY is not configured in the production environment.');
 let res:Response;
 try{res=await fetch(HOST+req.path,{method:req.method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Authorization:'Token '+key,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(req.body)})}
 catch(error){return {http:0,providerId:undefined,reportedState:'unknown',errorCode:'network_or_timeout' as const,providerErrorDetail:error instanceof Error?error.message.replace(/[\\r\\n\\t]+/g,' ').slice(0,160):'Network request failed or timed out.'}}
 // Keep a bounded, redacted diagnostic from the provider response. Do not save
 // request data, credentials, phone numbers, or the complete provider payload.
 const rawText=(await res.text().catch(()=>'' )).slice(0,4000);
 let raw:unknown=null;
 try{raw=rawText?JSON.parse(rawText):null}catch{raw=null}
 const row=object(raw)&&object(raw.data)?raw.data:raw;
 const providerId=object(row)&&Number.isSafeInteger(Number(row.id))&&Number(row.id)>0?Number(row.id):undefined;
 const state=object(row)&&(typeof row.Status==='string'||typeof row.status==='string')?String(row.Status??row.status).slice(0,32):'unknown';
 const reportedState=/^(success|successful|failed|fail|pending|processing)$/i.test(state)?state.toLowerCase():'unknown';
 const messageCandidates:string[]=[];
 const addMessage=(value:unknown)=>{
  if(typeof value==='string'&&value.trim())messageCandidates.push(value.trim());
  else if(typeof value==='number'||typeof value==='boolean')messageCandidates.push(String(value));
 };
 const collectMessages=(value:unknown,depth=0)=>{
  if(depth>5||value==null)return;
  if(typeof value==='string'){addMessage(value);return;}
  if(Array.isArray(value)){for(const item of value.slice(0,8))collectMessages(item,depth+1);return;}
  if(!object(value))return;
  for(const key of ['message','error','detail','description','errors','non_field_errors','messages']){
   if(Object.hasOwn(value,key))collectMessages(value[key],depth+1);
  }
  if(object(value.data))collectMessages(value.data,depth+1);
  if(object(value.response))collectMessages(value.response,depth+1);
  // Django/DRF validation payloads commonly put messages under field names.
  if(object(value.errors)){
   for(const [field,detail] of Object.entries(value.errors).slice(0,8)){
    if(typeof detail==='string')addMessage(field+': '+detail);
    else if(Array.isArray(detail))for(const item of detail.slice(0,4))if(typeof item==='string')addMessage(field+': '+item);
    else if(object(detail))collectMessages(detail,depth+1);
   }
  }
 };
 collectMessages(raw);
 if(typeof rawText==='string'&&!raw&&rawText.trim())addMessage(rawText.trim());
 const providerMessage=messageCandidates.find(v=>v.trim());
 const safeMessage=providerMessage?.replace(/[\\r\\n\\t\\0-\\x1f]+/g,' ').replace(/(?:Bearer|Token)\\s+[^\\s,;]+/gi,'[redacted]').replace(/(?:api[_ -]?key|authorization|secret|password)\\s*[:=]\\s*[^\\s,;]+/gi,'[redacted]').replace(/\\b0[789]\\d{9}\\b/g,'[phone]').replace(/https?:\\/\\/[^\\s]+/gi,'[url]').replace(/\\b[A-Za-z0-9_-]{24,}\\b/g,'[redacted]').replace(/\\s+/g,' ').trim().slice(0,240);
 const errorCode=!res.ok?('provider_http_'+res.status+(safeMessage?': '+safeMessage:'')):!object(row)||row.error||row.success===false?'provider_error'+(safeMessage?': '+safeMessage:''):state==='unknown'?'missing_status':!providerId?'missing_provider_reference':reportedState==='unknown'?'unknown_status':null;
 const stableErrorCode=!res.ok?'provider_http_error':!object(row)||row.error||row.success===false?'provider_error':state==='unknown'?'missing_status':!providerId?'missing_provider_reference':reportedState==='unknown'?'unknown_status':null;
 return {http:res.status,providerId,reportedState,errorCode:stableErrorCode,providerErrorDetail:safeMessage??null};
}

// Read only the authenticated account endpoint; no wallet value is sent to customers.
// Unknown or inconsistent response fields are not treated as a balance.
export function parseTosyWallet(body:unknown):number|null{
 if(!object(body)||body.error||body.status==='error'||body.success===false)return null;
 const rows=[body,...(object(body.data)?[body.data]:[]),...(object(body.user)?[body.user]:[])];
 const values=rows.flatMap(row=>['wallet_balance','balance'].filter(k=>Object.hasOwn(row,k)).map(k=>row[k]));
 if(!values.length)return null;
 const parsed=values.map(v=>typeof v==='number'||(typeof v==='string'&&/^\d+(?:\.\d{1,2})?$/.test(v))?Number(v)*100:NaN);
 if(parsed.some(n=>!Number.isFinite(n)||n<0||Math.abs(n-Math.round(n))>0.0001||!Number.isSafeInteger(Math.round(n)))||parsed.some(n=>Math.round(n)!==Math.round(parsed[0])))return null;
 return Math.round(parsed[0]);
}
let tosyWalletCache:{value:number;at:number}|null=null;
let tosyWalletPending:Promise<number|null>|null=null;
export async function readTosyWallet(fresh=true){
 const key=process.env.TOSY_API_KEY;
 // Preview and Production may both perform this read-only balance check.
 // Keep purchases separately gated by the wallet reservation and pilot controls.
 if(!key)return null;
 if(!fresh&&tosyWalletCache&&Date.now()-tosyWalletCache.at<30000)return tosyWalletCache.value;
 if(!fresh&&tosyWalletPending)return tosyWalletPending;
 const run=(async()=>{
  try{
   const r=await fetch(HOST+'/api/user/',{headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000)});
   const val=r.ok?parseTosyWallet(await r.json()):null;
   if(val!==null)tosyWalletCache={value:val,at:Date.now()};
   return val;
  }catch{return null}finally{tosyWalletPending=null}
 })();
 if(!fresh)tosyWalletPending=run;
 return run;
}
