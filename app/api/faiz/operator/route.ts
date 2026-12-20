import {NextResponse} from 'next/server';
import {operator,lookupQuota,banks,resolveAccount,fee,transferBank,submitPilot,pilotTable,transferCeiling} from '../../../../lib/faiz-operator';
import {faizNinRequest,faizTransferRequest} from '../../../../lib/faiz-services';
export const dynamic='force-dynamic';
export const maxDuration=60;
const reply=(payload:object,status=200)=>NextResponse.json(payload,{status,headers:{'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer'}});
const blocked=()=>reply({error:'Operator access only.'},403);
const failure=()=>reply({error:'Service unavailable. No new paid request was sent.'},503);
export async function GET(req:Request){
 try{
 const auth=await operator(req);
 if(!auth)return blocked();
 const {db,uid}=auth;
 const query=new URL(req.url).searchParams;
 if(query.get('action')==='banks'){
  if(!await lookupQuota(db,uid))return reply({error:'Lookup limit reached. Try again next hour.'},429);
  return reply({banks:await banks()});
 }
 const history=await db.from(pilotTable).select('kind,state').eq('user_id',uid);
 if(history.error)return failure();
 const state=(kind:string)=>history.data?.find(r=>r.kind===kind)?.state||null;
 const tf=fee('transfer'),nf=fee('nin'),bankCode=transferBank();
 return reply({operator:true,nin:{fee:nf,state:state('nin'),enabled:nf!==null&&!state('nin')},transfer:{fee:tf,bankCode,state:state('transfer'),enabled:tf!==null&&!!bankCode&&!state('transfer'),maxTotal:transferCeiling}});
 }catch{return failure();}
}
export async function POST(req:Request){
 try{
 const auth=await operator(req);
 if(!auth)return blocked();
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Invalid request.'},400);
 const {db,uid}=auth;
 const body=await req.json();
 if(!body||typeof body!=='object'||Array.isArray(body)||body.consent!==true)return reply({error:'Your consent is required.'},400);
 if(body.action==='resolve'){
  if(!await lookupQuota(db,uid))return reply({error:'Lookup limit reached. Try again next hour.'},429);
  try{return reply({account:await resolveAccount(body.accountNumber,body.bankCode)});}
  catch{return reply({error:'Account could not be verified. Check the details.'},422);}
 }
 const kind=body.action;
 if(kind!=='nin'&&kind!=='transfer')return reply({error:'Invalid request.'},400);
 const quoted=fee(kind);
 if(quoted===null||body.feeKobo!==quoted)return reply({error:'Pilot is unavailable or fee changed. No payment was sent.'},409);
 let amountKobo=0,request:ReturnType<typeof faizNinRequest>|ReturnType<typeof faizTransferRequest>;
 if(kind==='nin'){
  try{request=faizNinRequest(body.nin,body.phone);}catch{return reply({error:'Invalid NIN or phone number.'},400);}
 }else{
  amountKobo=body.amountKobo;
  if(!transferBank()||body.bankCode!==transferBank()||!Number.isSafeInteger(amountKobo)||amountKobo<100||amountKobo+quoted>transferCeiling)return reply({error:'Transfer exceeds the operator pilot bank or amount limit.'},400);
  if(!await lookupQuota(db,uid))return reply({error:'Lookup limit reached. Try again next hour.'},429);
  try{
   const account=await resolveAccount(body.accountNumber,body.bankCode);
   if(account.accountName!==body.accountName)return reply({error:'Account name changed; verify again.'},409);
   request=faizTransferRequest(account.accountNumber,account.bankCode,account.accountName,amountKobo/100,'Operator pilot');
  }catch{return reply({error:'Account could not be verified. No transfer sent.'},422);}
 }
 // Irreversible vendor call only after a durable, atomic, one-shot claim.
 const claim=await db.from(pilotTable).insert({user_id:uid,kind,state:'pending',amount_kobo:amountKobo,fee_kobo:quoted});
 if(claim.error)return reply({error:'Pilot could not be reserved or was already attempted. Do not retry; check status.'},409);
 let state:'reported_success'|'review'='review',reference:string|null=null;
 try{const result=await submitPilot(request);state=result.state;reference=result.reference;}catch{/* Unknown outcome: never retry */}
 const saved=await db.from(pilotTable).update({state,vendor_reference:reference,updated_at:new Date().toISOString()}).eq('user_id',uid).eq('kind',kind).eq('state','pending').select('state').single();
 if(saved.error||!saved.data)return reply({state:'pending',error:'Outcome needs review. Do not retry.'},202);
 return reply({state:saved.data.state,reference:kind==='transfer'?reference:null});
 }catch{return reply({error:'Request outcome could not be determined. Check pilot status before continuing.'},503);}
}
