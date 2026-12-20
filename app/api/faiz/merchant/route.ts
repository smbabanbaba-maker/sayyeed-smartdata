import {operator,pilotTable} from '../../../../lib/faiz-operator';
import {isMerchantKind,merchantOffer,merchantRequest,merchantSend,publicOffer} from '../../../../lib/faiz-merchant';
import {providerFor} from '../../../../lib/service-providers';
export const dynamic='force-dynamic';
export const maxDuration=45;
const reply=(payload:object,status=200)=>Response.json(payload,{status,headers:{'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer'}});
export async function GET(req:Request){
 try{
 const auth=await operator(req);if(!auth)return reply({error:'Operator access only.'},403);
 const kind=new URL(req.url).searchParams.get('kind');
 if(!isMerchantKind(kind))return reply({error:'Unknown service.'},400);
 const existing=await auth.db.from(pilotTable).select('state,vendor_reference').eq('user_id',auth.uid).eq('kind',kind).maybeSingle();
 if(existing.error)return reply({error:'Pilot unavailable.'},503);
 const offer=merchantOffer(kind);
 // Keep exam and electricity gated until secure product delivery and independent verification exist.
 const allowed=providerFor(kind)==='faiz'&&kind!=='data'&&kind!=='exam'&&kind!=='electricity';
 return reply({state:existing.data?.state||null,reference:existing.data?.vendor_reference||null,offer:offer&&allowed?publicOffer(offer):null,enabled:!existing.data&&!!offer&&allowed});
 }catch{return reply({error:'Pilot unavailable.'},503)}
}
export async function POST(req:Request){
 try{
 const auth=await operator(req);if(!auth)return reply({error:'Operator access only.'},403);
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'Invalid request.'},400);
 const x=await req.json();
 if(!x||!isMerchantKind(x.kind)||providerFor(x.kind)!=='faiz'||x.kind==='data'||x.kind==='exam'||x.kind==='electricity'||x.consent!==true)return reply({error:'Pilot not available.'},409);
 const o=merchantOffer(x.kind);
 if(!o)return reply({error:'No confirmed offer. No payment sent.'},409);
 let request:ReturnType<typeof merchantRequest>;
 try{request=merchantRequest(o,x)}catch{return reply({error:'Check the recipient, quote and consent. No payment sent.'},400)}
 // A unique row prevents duplicate provider calls even if the browser retries.
 const claim=await auth.db.from(pilotTable).insert({user_id:auth.uid,kind:o.kind,state:'pending',amount_kobo:o.amountKobo,fee_kobo:o.feeKobo});
 if(claim.error)return reply({error:'Already attempted or unavailable. Check status before attempting again.'},409);
 let outcome:Awaited<ReturnType<typeof merchantSend>>={state:'review',reference:null};
 try{outcome=await merchantSend(o,request)}catch{/* Unknown outcome: never repeat */}
 const saved=await auth.db.from(pilotTable).update({state:outcome.state,vendor_reference:outcome.reference,updated_at:new Date().toISOString()}).eq('user_id',auth.uid).eq('kind',o.kind).eq('state','pending').select('state').single();
 if(saved.error||!saved.data)return reply({state:'pending',error:'Review required. Do not retry.'},202);
 return reply({state:outcome.state,reference:outcome.reference,...(o.kind==='validation'&&outcome.name?{name:outcome.name}:{})});
 }catch{return reply({error:'Outcome unknown. Check pilot status before trying again.'},503)}
}
