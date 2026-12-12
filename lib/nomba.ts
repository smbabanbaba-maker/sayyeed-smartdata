import {createClient} from '@supabase/supabase-js';
import {createHmac,timingSafeEqual} from 'node:crypto';
export function admin(){
 return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, (process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY)!,{auth:{persistSession:false,autoRefreshToken:false}});
}
export function enabled(id:string){
 return process.env.VERCEL_ENV==='production' && !!process.env.NOMBA_LIVE_WEBHOOK_SECRET &&
 (id===process.env.NOMBA_TEST_OPERATOR_USER_ID || process.env.NOMBA_FUNDING_ENABLED==='true');
}
export async function provider(){
 const {NOMBA_LIVE_CLIENT_ID:client_id,NOMBA_LIVE_CLIENT_SECRET:client_secret,NOMBA_LIVE_ACCOUNT_ID:accountId}=process.env;
 if(!accountId||!client_id||!client_secret)throw Error();
 const base='https://api.nomba.com/v1';
 const headers={accountId,'Content-Type':'application/json'};
 const options={redirect:'error',cache:'no-store'} as const;
 const res=await fetch(base+'/auth/token/issue',{...options,headers,method:'POST',signal:AbortSignal.timeout(10000),body:JSON.stringify({client_id,client_secret,grant_type:'client_credentials'})});
 const token=(await res.json()).data?.access_token;
 if(!res.ok||!token)throw Error();
 return async(path:string,body?:object)=>fetch(base+path,{...options,headers:{...headers,Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000),method:body?'POST':'GET',body:JSON.stringify(body)});
}
type Fields=Record<string,string|number>;
export function signed(event:{event_type:string,requestId:string,data:{merchant:Fields,transaction:Fields}},headers:Headers,secret:string){
 const {merchant:m,transaction:t}=event.data;
 const fields=[event.event_type,event.requestId,m.userId,m.walletId,t.transactionId,t.type,t.time,t.responseCode==='null'?'':t.responseCode??'',headers.get('nomba-timestamp')];
 if(!secret||fields.some((x,i)=>typeof x!=='string'||(!x&&i!==7)))return false;
 const expected=createHmac('sha256',secret).update(fields.join(':')).digest('base64');
 const received=Buffer.from(headers.get('nomba-signature')||'');
 return received.length===expected.length&&timingSafeEqual(received,Buffer.from(expected));
}
export function verifiedAmount(record:Fields,t:Fields){
 if(record.status!=='SUCCESS'||record.id!==t.transactionId||record.type!=='vact_transfer'||
 t.type!==record.type||record.aliasAccountReference!==t.aliasAccountReference||
 record.aliasAccountNumber!==t.aliasAccountNumber||!/^es-[0-9a-f]{32}$/.test(String(record.aliasAccountReference))||
 !/^\d{10}$/.test(String(record.aliasAccountNumber))||(record.currency&&record.currency!=='NGN'))return 0;
 function kobo(v:string|number){
 const [whole,fraction='']=String(v).split('.');
 return /^\d{1,13}(\.\d{1,2})?$/.test(String(v))?Number(whole)*100+Number(fraction.padEnd(2,'0')):0;
 }
 const amount=kobo(record.amount);
 return amount===kobo(t.transactionAmount)?amount:0;
}
