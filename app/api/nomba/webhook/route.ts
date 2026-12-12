import {admin,provider,signed,verifiedAmount} from '../../../../lib/nomba';
export async function POST(req:Request){
 const reply=(status:number)=>Response.json({received:status===200},{status});
 const secret=process.env.NOMBA_LIVE_WEBHOOK_SECRET;
 if(!secret||process.env.VERCEL_ENV!=='production')return reply(503);
 const e=await req.json().catch(()=>null);
 if(!e?.data?.transaction||!e.data.merchant||!signed(e,req.headers,secret))return reply(401);
 const t=e.data.transaction;
 if(e.event_type!=='payment_success'||t.type!=='vact_transfer')return reply(200);
 if(!/^[A-Za-z0-9_-]{1,150}$/.test(t.transactionId))return reply(400);
 try{
 const call=await provider();
 const res=await call('/transactions/accounts/single?transactionRef='+encodeURIComponent(t.transactionId));
 const result=await res.json();
 if(!res.ok||result.code!=='00')return reply(503);
 const kobo=verifiedAmount(result.data,t);
 if(!kobo)return reply(503);
 const {data,error}=await admin().rpc('sayyeed_credit_nomba',{ref:result.data.aliasAccountReference,acct:String(result.data.aliasAccountNumber),tx:result.data.id,kobo});
 return reply(!error&&data===true?200:503);
 }catch{return reply(503)}
}
