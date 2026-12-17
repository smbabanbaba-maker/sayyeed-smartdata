// Tosy official public Postman reference:
// https://documenter.getpostman.com/view/14036001/VUqrNGmA
// No response schema or provider idempotency is documented. Purchase builders are
// prepared but must NOT be called until wallet reconciliation is verified.
import {tosyNetworks,tosyDataPlans,tosyCableNetworks,tosyCablePlans,tosyDiscos} from './tosy-catalog';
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
 return process.env.VERCEL_ENV==='production'&&!!process.env.TOSY_API_KEY&&!!process.env.NOMBA_TEST_OPERATOR_USER_ID&&userId===process.env.NOMBA_TEST_OPERATOR_USER_ID;
}
export async function submitTosyPilot(phone:string,ported:boolean) {
 const req=tosyDataRequest('MTN',phone,TOSY_PILOT_PLAN_ID,ported);
 const key=process.env.TOSY_API_KEY;
 if(!key)throw Error('Tosy unavailable');
 const res=await fetch(HOST+req.path,{method:req.method,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{Authorization:'Token '+key,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(req.body)});
 const raw:unknown=await res.json().catch(()=>null);
 const row=object(raw)&&object(raw.data)?raw.data:raw;
 // Receipt data is restricted to non-secret correlation fields. Do not guess delivery/refund.
 const providerId=object(row)&&Number.isSafeInteger(Number(row.id))&&Number(row.id)>0?Number(row.id):undefined;
 const state=object(row)&&(typeof row.Status==='string'||typeof row.status==='string')?String(row.Status??row.status):'unknown';
 const reportedState=/^(success|successful|failed|fail|pending|processing)$/i.test(state)?state.toLowerCase():'unknown';
 return {http:res.status,providerId,reportedState};
}
