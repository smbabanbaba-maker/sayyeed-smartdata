import {admin} from '../../../../lib/nomba';
export const runtime='nodejs';
export const maxDuration=10;
const reply=(status:number)=>Response.json({received:status===200},{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
const amountKobo=(v:unknown)=>{
 if(typeof v!=='number'&&!(typeof v==='string'&&/^\d+(\.\d{1,2})?$/.test(v)))return -1;
 const n=Number(v)*100;
 return Number.isFinite(n)&&n>0&&Number.isSafeInteger(Math.round(n))&&Math.abs(n-Math.round(n))<1e-5?Math.round(n):-1;
};
export async function POST(req:Request){
 let body:Record<string,unknown>;
 try{
  const raw=await req.text();if(raw.length>12000)return reply(413);
  const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return reply(400);
  body=parsed as Record<string,unknown>;
 }catch{return reply(400)}
 const ident=text(body.ident),phone=text(body.mobile_number),customerRef=text(body.customer_ref??body.customerRef),status=text(body.Status).toLowerCase(),amount=amountKobo(body.plan_amount);
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(ident)||!/^0[789]\d{9}$/.test(phone)||amount<=0||!['successful','success','failed','failure'].includes(status))return reply(400);
 try{
  const db=admin();
  const match=await db.from('sayyeed_alrahuz_orders').select('order_ref,supplier_cost,checked_at').eq('vendor_reference',ident).maybeSingle();
  if(match.error)return reply(503);
  if(!match.data){
   // ALRAHUZ may call the webhook before the purchase response saves ident.
   // Persist only a non-authoritative hint; the verified GET remains the sole
   // authority for wallet settlement or refund.
   const queued=await db.from('sayyeed_alrahuz_webhook_events').upsert({
    ident,customer_ref:/^[A-Za-z0-9_-]{1,128}$/.test(customerRef)?customerRef:null,mobile_number:phone,amount_kobo:amount,
    status_hint:status==='successful'||status==='success'?'success':'review',
    received_at:new Date().toISOString()
   },{onConflict:'ident'});
   return reply(queued.error?503:200);
  }
  if(match.data.checked_at)return reply(200);
  if(Number(match.data.supplier_cost)!==amount)return reply(200);
  const order=await db.from('sayyeed_orders').select('phone,service,state').eq('ref',match.data.order_ref).maybeSingle();
  if(order.error)return reply(503);
  if(!order.data||order.data.service!=='Data'||order.data.phone!==phone||order.data.state!=='pending')return reply(200);
  // Provider callbacks are not cryptographically signed. Record them only as
  // a review hint; never debit, refund, or settle a wallet from this callback.
  const update=await db.from('sayyeed_alrahuz_orders').update({reported_state:status==='successful'||status==='success'?'success':'review'}).eq('order_ref',match.data.order_ref).is('checked_at',null);
  return reply(update.error?503:200);
 }catch{return reply(503)}
}
