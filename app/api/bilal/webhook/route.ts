import {admin} from '../../../../lib/nomba';
import {readBilalEvent} from '../../../../lib/bilal-webhook';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=10;
const reply=(status:string,code=200)=>Response.json({status},{status:code,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 const token=process.env.BILAL_API_KEY?.trim();
 if(!token||token.startsWith('sk_test_'))return reply('unavailable',503);
 const len=Number(req.headers.get('content-length')||0);
 if(len>32768)return reply('too_large',413);
 try{
  const raw=await req.text();
  const result=readBilalEvent(raw,req.headers.get('x-bilalsada-signature')||'',token);
  if(!result)return reply('invalid_signature_or_payload',401);
  if(result.ignored)return reply('ignored');
  // Persist first, acknowledge only on success. No automatic wallet credit or
  // refund until a verified provider order is linked to an internal reference.
  const {error}=await admin().from('sayyeed_bilal_events').upsert(result.row,{onConflict:'event_hash',ignoreDuplicates:true});
  return error?reply('unavailable',503):reply('accepted');
 }catch{return reply('unavailable',503)}
}
