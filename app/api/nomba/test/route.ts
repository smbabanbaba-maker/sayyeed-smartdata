import {NextResponse} from 'next/server';
import {createClient} from '@supabase/supabase-js';
export const dynamic='force-dynamic';
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!token||token.length>8192)return reply({error:'Sign in required'},401);
 if(!url||!key)return reply({error:'Authentication unavailable'},503);
 try{
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.auth.getUser(token);
 if(error||!data.user)return reply({error:'Sign in required'},401);
 // Operator-only diagnostic, disabled unless explicitly configured.
 const allowed=process.env.NOMBA_TEST_OPERATOR_USER_ID;
 if(!allowed||data.user.id!==allowed)return reply({error:'Sandbox diagnostic restricted to configured operator'},403);
 if(process.env.NOMBA_MODE!=='test')return reply({error:'Sandbox mode is not enabled'},503);
 const client_id=process.env.NOMBA_TEST_CLIENT_ID,client_secret=process.env.NOMBA_TEST_CLIENT_SECRET,account=process.env.NOMBA_TEST_ACCOUNT_ID;
 if(!client_id||!client_secret||!account)return reply({error:'Sandbox credentials missing'},503);
 const response=await fetch('https://sandbox.nomba.com/v1/auth/token/issue',{method:'POST',headers:{'Content-Type':'application/json',accountId:account},body:JSON.stringify({grant_type:'client_credentials',client_id,client_secret}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 if(!response.ok)return reply({error:'Nomba sandbox authentication rejected',providerStatus:response.status},502);
 const payload=await response.json();
 if(typeof payload.data?.access_token!=='string'||!payload.data.access_token)return reply({error:'Nomba did not return an access token'},502);
 return reply({environment:'sandbox',authenticated:true,liveFunding:false,walletCredited:false});
 }catch{return reply({error:'Sandbox connection unavailable'},503)}
}
