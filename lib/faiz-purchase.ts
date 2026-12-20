// Faiz purchase contract from the operator's API guide.
// Preparation only: no fetch or checkout activation until live prices,
// network IDs, receipt reconciliation and transaction checks are verified.
type FaizDataBody = {network:number;plan:number;mobile_number:string};
type FaizAirtimeBody = {network:string;amount:number;phone:string};
type FaizRequest =
 | {path:'/api/data/';method:'POST';body:FaizDataBody}
 | {path:'/api/topup/';method:'POST';body:FaizAirtimeBody};
const phoneOk=(phone:unknown):phone is string=>typeof phone==='string'&&/^0[789]\d{9}$/.test(phone);
const positiveId=(id:unknown):id is number=>typeof id==='number'&&Number.isSafeInteger(id)&&id>0;

export function faizDataRequest(networkId:number,planId:number,phone:string):FaizRequest {
 // IDs must be sourced from a verified priced plan, never inferred from
 // another provider or the example in the purchase documentation.
 if(!positiveId(networkId)||!positiveId(planId)||!phoneOk(phone))throw Error('Invalid Faiz data request');
 return {path:'/api/data/',method:'POST',body:{network:networkId,plan:planId,mobile_number:phone}};
}

export function faizAirtimeRequest(networkId:string,amount:number,phone:string):FaizRequest {
 // Preserve the documented string ID. Do not infer a carrier mapping:
 // the guide lists both 9MOBILE and ETISALAT and omits Airtel.
 if(typeof networkId!=='string'||!/^[1-4]$/.test(networkId)||!positiveId(amount)||!phoneOk(phone))throw Error('Invalid Faiz airtime request');
 return {path:'/api/topup/',method:'POST',body:{network:networkId,amount,phone}};
}

export function faizRequestInit(req:FaizRequest,apiKey:string):RequestInit {
 if(typeof apiKey!=='string'||!apiKey||/\s/.test(apiKey))throw Error('Faiz credentials unavailable');
 return {method:req.method,headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(req.body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)};
}

type Receipt={reportedState:'success'|'error'|'unknown';reference?:string};
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const reference=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(v);
export function faizPurchaseReceipt(req:FaizRequest,body:unknown,http:number):Receipt {
 // Expose a reported state only: this does not authorize wallet settlement,
 // automatic retries, refunds, or fulfillment claims.
 if(!object(body))return {reportedState:'unknown'};
 if(body.status==='error')return {reportedState:'error'};
 if(body.status!=='success'||!Number.isInteger(http)||http<200||http>=300)return {reportedState:'unknown'};
 if(req.path==='/api/data/'){
  if(body.phone!==req.body.mobile_number||typeof body.plan!=='string'||!body.plan.trim()||!reference(body.reference))return {reportedState:'unknown'};
  return {reportedState:'success',reference:body.reference};
 }
 return reference(body.transaction_id)?{reportedState:'success',reference:body.transaction_id}:{reportedState:'unknown'};
}
