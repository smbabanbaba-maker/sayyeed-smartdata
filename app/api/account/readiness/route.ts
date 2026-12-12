import {enabled} from '../../../../lib/nomba';
import {NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(request:Request){
 const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
 if(!token||token.length>8192)return reply({error:'Authentication required'},401);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key)return reply({error:'Authentication unavailable'},503);
 try{
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:'Bearer '+token}}});
 const {data,error}=await db.auth.getUser(token);
 if(error||!data.user)return reply({error:'Authentication required'},401);
 const ledger=await db.rpc('sayyeed_wallet_summary',{});
 const valid=!ledger.error&&typeof ledger.data?.balance_kobo==='string'&&Array.isArray(ledger.data?.entries);
 return reply({account:'verified',walletLedger:valid?'reachable':'unverified',catalogConfigured:Boolean(process.env.BILAL_API_KEY),paymentGateway:enabled(data.user.id)?'Nomba configured':'not enabled',livePurchases:false,refunds:false,developerSandbox:true});
 }catch{return reply({error:'Service temporarily unavailable'},503)}
}
