// Tosy official public Postman reference:
// https://documenter.getpostman.com/view/14036001/VUqrNGmA
// Provider transaction reads are supported below. Purchases remain disabled until
// the provider's query semantics and atomic wallet/refund reconciliation are verified.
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

export type TosyTransactionState='success'|'failed'|'pending'|'unknown';
export function normalizeTosyTransactionState(value:unknown):TosyTransactionState {
 if(typeof value!=='string')return 'unknown';
 const s=value.trim().toLowerCase();
 if(['success','successful','completed','complete'].includes(s))return 'success';
 if(['failed','fail','failure','reversed','refunded'].includes(s))return 'failed';
 if(['pending','processing','queued','initiated'].includes(s))return 'pending';
 return 'unknown';
}
export function parseTosyDataTransactions(body:unknown){
 if(!object(body)||!Array.isArray(body.results)||!Number.isSafeInteger(body.count))return null;
 const results=body.results.map((item)=>{
  if(!object(item))return null;
  const id=Number(item.id);
  if(!Number.isSafeInteger(id)||id<=0)return null;
  return {
   id,
   network:Number.isSafeInteger(Number(item.network))?Number(item.network):null,
   plan:Number.isSafeInteger(Number(item.plan))?Number(item.plan):null,
   status:normalizeTosyTransactionState(item.Status??item.status),
   balanceBefore:typeof item.balance_before==='string'||typeof item.balance_before==='number'?String(item.balance_before):null,
   balanceAfter:typeof item.balance_after==='string'||typeof item.balance_after==='number'?String(item.balance_after):null,
   planName:typeof item.plan_name==='string'?item.plan_name:null,
   planAmount:typeof item.plan_amount==='string'||typeof item.plan_amount==='number'?String(item.plan_amount):null
  };
 });
 if(results.some(x=>x===null))return null;
 return {count:body.count as number,next:typeof body.next==='string'?body.next:null,previous:typeof body.previous==='string'?body.previous:null,results};
}
async function tosyRead(path:string){
 const key=process.env.TOSY_API_KEY;
 if(!key)return {ok:false as const,error:'not_configured' as const};
 try{
  const response=await fetch(HOST+path,{method:'GET',headers:{Authorization:'Token '+key,Accept:'application/json'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  const text=await response.text().catch(()=> '');
  let body:unknown=null;
  try{body=text?JSON.parse(text):null}catch{return {ok:false as const,error:'invalid_json' as const,http:response.status};}
  if(!response.ok)return {ok:false as const,error:'provider_http_error' as const,http:response.status};
  return {ok:true as const,http:response.status,body};
 }catch{return {ok:false as const,error:'network_or_timeout' as const};}
}
export async function getTosyDataTransactions(){
 const result=await tosyRead('/api/data/');
 if(result.ok===false)return {ok:false as const,error:result.error,...('http' in result?{http:result.http}:{})};
 const parsed=parseTosyDataTransactions(result.body);
 return parsed?{ok:true as const,http:result.http,data:parsed}:{ok:false as const,error:'unexpected_response_schema' as const,http:result.http};
}
export async function getTosyDataTransaction(id:number){
 if(!Number.isSafeInteger(id)||id<=0)return {ok:false as const,error:'invalid_transaction_id' as const};
 const result=await tosyRead(tosyQueryPath('data',id));
 if(result.ok===false)return {ok:false as const,error:result.error,...('http' in result?{http:result.http}:{})};
 if(!object(result.body))return {ok:false as const,error:'unexpected_response_schema' as const,http:result.http};
 const row=object(result.body.data)?result.body.data:result.body;
 const providerId=Number(row.id);
 if(!Number.isSafeInteger(providerId)||providerId<=0)return {ok:false as const,error:'unexpected_response_schema' as const,http:result.http};
 return {ok:true as const,http:result.http,data:{
  id:providerId,
  status:normalizeTosyTransactionState(row.Status??row.status),
  network:Number.isSafeInteger(Number(row.network))?Number(row.network):null,
  plan:Number.isSafeInteger(Number(row.plan))?Number(row.plan):null,
  balanceBefore:typeof row.balance_before==='string'||typeof row.balance_before==='number'?String(row.balance_before):null,
  balanceAfter:typeof row.balance_after==='string'||typeof row.balance_after==='number'?String(row.balance_after):null,
  planName:typeof row.plan_name==='string'?row.plan_name:null,
  planAmount:typeof row.plan_amount==='string'||typeof row.plan_amount==='number'?String(row.plan_amount):null,
  planAmountKobo:(()=>{const value=typeof row.plan_amount==='number'?String(row.plan_amount):typeof row.plan_amount==='string'?row.plan_amount.trim():'';if(!/^\d+(?:\.\d{1,2})?$/.test(value))return null;const n=Number(value)*100;return Number.isSafeInteger(Math.round(n))&&Math.abs(n-Math.round(n))<0.00001?Math.round(n):null;})(),
  ident:typeof row.ident==='string'&&/^[-A-Za-z0-9_]{1,128}$/.test(row.ident.trim())?row.ident.trim():null,
  mobileNumber:typeof row.mobile_number==='string'&&/^0[789]\d{9}$/.test(row.mobile_number.trim())?row.mobile_number.trim():null
 }};
}

// Account endpoint: authenticated, read-only. Unknown fields are not treated as balance.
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
export const TOSY_PILOT_PLAN_ID=208;
export const TOSY_PILOT_RETAIL=218;
export function tosyPilotAllowed(_userId:string) {return false;}
export async function submitTosyPilot(phone:string,ported:boolean) {return submitTosyData('MTN',phone,TOSY_PILOT_PLAN_ID,ported)}
export type TosyProviderOrder = { id:number; ident:string; network:number; plan:number; mobileNumber:string; planAmountKobo:number; status:TosyTransactionState };
export function parseTosyProviderOrder(body:unknown):TosyProviderOrder|null {
 if(!object(body))return null;
 const row=object(body.data)?body.data:object(body.result)?body.result:body;
 if(row.error||row.success===false)return null;
 const id=Number(row.id),network=Number(row.network),plan=Number(row.plan);
 const ident=typeof row.ident==='string'?row.ident.trim():'';
 const mobileNumber=typeof row.mobile_number==='string'?row.mobile_number.trim():'';
 const amount=row.plan_amount;
 if(!Number.isSafeInteger(id)||id<=0||!/^[-A-Za-z0-9_]{1,128}$/.test(ident)||!Number.isSafeInteger(network)||network<=0||!Number.isSafeInteger(plan)||plan<=0||!/^0[789]\d{9}$/.test(mobileNumber))return null;
 const amountText=typeof amount==='number'?String(amount):typeof amount==='string'?amount.trim():'';
 if(!/^\d+(?:\.\d{1,2})?$/.test(amountText))return null;
 const planAmountKobo=Math.round(Number(amountText)*100);
 if(!Number.isSafeInteger(planAmountKobo)||planAmountKobo<=0||Math.abs(Number(amountText)*100-planAmountKobo)>0.00001)return null;
 return {id,ident,network,plan,mobileNumber,planAmountKobo,status:normalizeTosyTransactionState(row.Status??row.status)};
}
export async function submitTosyData(network:string,phone:string,planId:number,ported:boolean) {
 const req=tosyDataRequest(network,phone,planId,ported);
 const key=process.env.TOSY_API_KEY;
 if(!key)throw Error('TOSY_API_KEY is not configured in the production environment.');
 let res:Response;
 try{res=await fetch(HOST+req.path,{method:req.method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Authorization:'Token '+key,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(req.body)})}
 catch(error){return {http:0,providerId:undefined,providerOrder:null,reportedState:'unknown',errorCode:'network_or_timeout' as const,providerErrorDetail:error instanceof Error?error.message.replace(/[\\r\\n\\t]+/g,' ').slice(0,160):'Network request failed or timed out.'}}
 const rawText=(await res.text().catch(()=>'' )).slice(0,4000);
 let raw:unknown=null;
 try{raw=rawText?JSON.parse(rawText):null}catch{raw=null}
 const row=object(raw)&&object(raw.data)?raw.data:raw;
 const providerId=object(row)&&Number.isSafeInteger(Number(row.id))&&Number(row.id)>0?Number(row.id):undefined;
 const state=object(row)&&(typeof row.Status==='string'||typeof row.status==='string')?String(row.Status??row.status).slice(0,32):'unknown';
 const reportedState=/^(success|successful|failed|fail|pending|processing)$/i.test(state)?state.toLowerCase():'unknown';
 const messageCandidates:string[]=[];
 const collectMessages=(value:unknown,depth=0,key='')=>{
  if(depth>5||value===null||value===undefined)return;
  if(/^(?:id|ident|mobile_number|phone|token|authorization|api_key|password)$/i.test(key))return;
  if(typeof value==='string'){if(value.trim())messageCandidates.push(value.trim());return;}
  if(Array.isArray(value)){for(const item of value)collectMessages(item,depth+1,key);return;}
  if(!object(value))return;
  for(const [childKey,child] of Object.entries(value))collectMessages(child,depth+1,childKey);
 };
 collectMessages(raw);
 if(typeof rawText==='string'&&!raw&&rawText.trim())messageCandidates.push(rawText.trim());
 const safeMessage=messageCandidates[0]?.replace(/[\r\n\t]+/g,' ').replace(/(?:Bearer|Token)\s+[^\s]+/gi,'[redacted]').replace(/\b0[789]\d{9}\b/g,'[phone]').replace(/https?:\/\/[^\s]+/gi,'[url]').slice(0,200);
 const stableErrorCode=!res.ok?'provider_http_error':!object(row)||row.error||row.success===false?'provider_error':state==='unknown'?'missing_status':!providerId?'missing_provider_reference':reportedState==='unknown'?'unknown_status':null;
 return {http:res.status,providerId,providerOrder:parseTosyProviderOrder(raw),reportedState,errorCode:stableErrorCode,providerErrorDetail:safeMessage??null};
}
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
