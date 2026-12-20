import {faizDataRequest,faizAirtimeRequest,faizRequestInit,faizPurchaseReceipt} from './faiz-purchase.ts';
import {faizElectricityRequest,faizSmsRequest,faizExamRequest,faizValidationRequest} from './faiz-services.ts';
export const merchantKinds=['data','airtime','sms','exam','electricity','validation'] as const;
export type MerchantKind=typeof merchantKinds[number];
export const isMerchantKind=(v:unknown):v is MerchantKind=>typeof v==='string'&&(merchantKinds as readonly string[]).includes(v);
type Offer={kind:MerchantKind;title:string;amountKobo:number;feeKobo:number;network?:'MTN';planId?:number;sender?:string;serviceID?:string;meterType?:'prepaid'|'postpaid';cardTypeId?:number;expiresAt:string};
type Input={phone?:string;message?:string;account?:string;meterName?:string;consent?:boolean;amountKobo?:number;feeKobo?:number;offerId?:string};
const int=(n:unknown,min:number,max:number):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;
const textOk=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const serviceCode=(s:unknown):s is string=>typeof s==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)&&s.length<=80;
const phoneOk=(v:unknown):v is string=>typeof v==='string'&&/^0[789]\d{9}$/.test(v);
const safeRef=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const own=(v:unknown):v is Record<string,any>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function merchantOffer(kind:MerchantKind,env=process.env,now=Date.now()):Offer|null{
 if(env.VERCEL_ENV!=='production'||!env.VTU_API_KEY||env.VTU_API_KEY.startsWith('sk_test_'))return null;
 if(kind==='data'){
  // Developer Hub ID 213 + MTN purchase screen verified together on 20 Dec 2026.
  // Network=1 is the MTN example in Faiz's Data Subscription contract.
  // One small owner-only request; this is not a public price feed.
  const expiresAt='2026-12-22T00:00:00+01:00';
  if(env.FAIZ_DATA_PILOT_DISABLED==='true'||now>=Date.parse(expiresAt))return null;
  return {kind,title:'MTN 75 MB · 1 day',amountKobo:8500,feeKobo:0,network:'MTN',planId:213,expiresAt};
 }
 // All other provider terms must be confirmed individually, then entered by operator.
 // A consumer-listed price is NOT an API fee confirmation. Unknown values fail closed.
 let cfg:unknown;
 try{cfg=JSON.parse(env.FAIZ_MERCHANT_PILOT_OFFERS||'{}')}catch{return null}
 if(!own(cfg)||!Object.hasOwn(cfg,kind)||!own(cfg[kind]))return null;
 const c=cfg[kind];
 const exp=typeof c.expiresAt==='string'?Date.parse(c.expiresAt):NaN;
 if(c.enabled!==true||!Number.isFinite(exp)||exp<=now||exp-now>7*86400000||!textOk(c.title,100)||!int(c.amountKobo,0,1000000)||!int(c.feeKobo,0,1000000)||c.amountKobo+c.feeKobo>1000000)return null;
 const common={kind,title:c.title,amountKobo:c.amountKobo,feeKobo:c.feeKobo,expiresAt:c.expiresAt};
 if(kind==='airtime'&&c.network==='MTN'&&int(c.amountKobo,100,10000)&&c.amountKobo%100===0)return {...common,network:'MTN'};
 if(kind==='sms'&&c.amountKobo===0&&c.feeKobo>0&&typeof c.sender==='string'&&/^[a-zA-Z0-9_ ]{1,11}$/.test(c.sender)&&c.sender.trim())return {...common,sender:c.sender};
 if(kind==='exam'&&c.amountKobo>0&&int(c.cardTypeId,1,1000000))return {...common,cardTypeId:c.cardTypeId};
 if(kind==='validation'&&c.amountKobo===0&&serviceCode(c.serviceID))return {...common,serviceID:c.serviceID};
 // Electricity cannot be paid until the meter is validated separately by an operator.
 if(kind==='electricity'&&c.amountKobo>=100&&serviceCode(c.serviceID)&&['prepaid','postpaid'].includes(c.meterType)&&c.meterValidationConfirmed===true)return {...common,serviceID:c.serviceID,meterType:c.meterType};
 return null;
}
export const offerId=(o:Offer)=>[o.kind,o.title,o.amountKobo,o.feeKobo,o.network,o.planId,o.sender,o.serviceID,o.meterType,o.cardTypeId,o.expiresAt].join('|');
export function publicOffer(o:Offer){return {id:offerId(o),title:o.title,amountKobo:o.amountKobo,feeKobo:o.feeKobo,network:o.network,planId:o.planId,sender:o.sender,serviceID:o.serviceID,meterType:o.meterType,expiresAt:o.expiresAt}}
export function merchantRequest(o:Offer,input:Input){
 if(input.consent!==true||input.offerId!==offerId(o)||input.amountKobo!==o.amountKobo||input.feeKobo!==o.feeKobo)throw Error('Offer changed or consent missing');
 switch(o.kind){
  case 'data':return faizDataRequest(1,o.planId!,input.phone!);
  case 'airtime':return faizAirtimeRequest('1',o.amountKobo/100,input.phone!);
  case 'sms':
   if(!phoneOk(input.phone)||typeof input.message!=='string'||!/^[A-Za-z0-9 .,!?'-]{1,140}$/.test(input.message)||!input.message.trim())throw Error('One recipient and one simple SMS only');
   return faizSmsRequest(o.sender!,[input.phone],input.message);
  case 'exam':return faizExamRequest(o.cardTypeId!,1);
  case 'validation':return faizValidationRequest(o.serviceID!,input.account!);
  case 'electricity':
   if(!textOk(input.meterName,120))throw Error('Confirm meter owner');
   return faizElectricityRequest(o.serviceID!,input.account!,o.meterType!,o.amountKobo/100,input.phone!);
 }
}
type Request=ReturnType<typeof merchantRequest>;
type Outcome={state:'reported_success'|'review';reference:string|null;name?:string;details?:string};
export function merchantReceipt(o:Offer,req:Request,body:unknown,http:number):Outcome{
 const review:Outcome={state:'review',reference:null};
 if(!own(body)||http<200||http>=300||body.status!=='success')return review;
 if(req.path==='/api/data/'||req.path==='/api/topup/'){
  const result=faizPurchaseReceipt(req,body,http);
  if(result.reportedState!=='success'||!safeRef(result.reference))return review;
  if(req.path==='/api/data/'&&(!textOk(body.plan,160)||!body.plan.replace(/\s/g,'').toLowerCase().includes('75mb')))return review;
  return {state:'reported_success',reference:result.reference};
 }
 if(req.path==='/api/bulksms/'){
  if(body.recipients!==1||typeof body.total_cost!=='number'||Math.abs(body.total_cost*100-o.feeKobo)>1e-6||!safeRef(body.transaction_id))return review;
  return {state:'reported_success',reference:body.transaction_id};
 }
 if(req.path==='/api/validate/'){
  return textOk(body.customer_name,120)?{state:'reported_success',reference:null,name:body.customer_name}:review;
 }
 // Exam PIN and electricity token need secure delivery/storage and reconciliation;
 // never expose or store the raw codes with the generic pilot. Provider review required.
 return review;
}
export async function merchantSend(o:Offer,req:Request,env=process.env){
 const key=env.VTU_API_KEY;
 if(!key||env.VERCEL_ENV!=='production'||/\s/.test(key))throw Error('Unavailable');
 const common={method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(req.body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)} as RequestInit;
 const r=await fetch('https://faizsmartdata.com'+req.path,req.path==='/api/data/'||req.path==='/api/topup/'?faizRequestInit(req,key):common);
 return merchantReceipt(o,req,await r.json(),r.status);
}
