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
 const raw=await req.text();if(raw.length>2048)return reply({error:'Request too large'},413);
 const action=raw?JSON.parse(raw).action:'auth';
 if(action==='auth'||action===undefined)return reply({environment:'sandbox',authenticated:true,liveFunding:false,walletCredited:false});
 if(!['lookup','create'].includes(action))return reply({error:'Unsupported action'},400);
 const ref='sayyeed-test-'+data.user.id.replace(/-/g,'');
 const headers={Authorization:'Bearer '+payload.data.access_token,accountId:account,'Content-Type':'application/json'};
 const base='https://sandbox.nomba.com/v1/accounts/virtual';
 const lookup=await fetch(base+'/'+encodeURIComponent(ref),{headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
 let result=await lookup.json();
 if(lookup.status===404&&action==='create'){
 const created=await fetch(base,{method:'POST',headers,body:JSON.stringify({accountRef:ref,accountName:'EL SAYYEED SUB TEST'}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
 result=await created.json();
 if(!created.ok)return reply({error:'Sandbox account creation not confirmed; look up before retrying',providerStatus:created.status},502);
 }else if(!lookup.ok)return reply({error:'Sandbox lookup unsuccessful',providerStatus:lookup.status},502);
 const va=result.data;
 if(result.code!=='00'||!va||va.accountRef!==ref||va.currency!=='NGN'||!/^\d{10}$/.test(String(va.bankAccountNumber)))return reply({error:'Provider account response not verified'},502);
 const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 if(!serviceKey)return reply({error:'Sandbox account storage unavailable'},503);
 const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 if(typeof va.bankName!=='string'||typeof va.bankAccountName!=='string'||va.expired===true)return reply({error:'Account details invalid or expired'},502);
 const {error:saveError}=await admin.from('sayyeed_nomba_sandbox_accounts').upsert({user_id:data.user.id,account_ref:ref,bank_name:va.bankName,account_name:va.bankAccountName,account_number:String(va.bankAccountNumber)},{onConflict:'user_id'});
 if(saveError)return reply({error:'Sandbox account storage failed'},503);
 return reply({environment:'sandbox',authenticated:true,account:{reference:ref,bankName:va.bankName,accountName:va.bankAccountName,accountNumber:va.bankAccountNumber,expired:va.expired===true},liveFunding:false,walletCredited:false});
 }catch{return reply({error:'Sandbox connection unavailable'},503)}
}
