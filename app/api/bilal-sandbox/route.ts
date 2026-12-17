import {admin} from '../../../lib/nomba';
import {randomUUID} from 'node:crypto';
export const dynamic='force-dynamic';
export const maxDuration=30;
const response=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const fixtures={
 smile:{path:'/api/sak',body:{plan_id:123,account:'00000000000'}},
 alpha:{path:'/api/sak',body:{plan_id:123,account:'00000000000'}},
 kirani:{path:'/api/sak',body:{plan_id:123,account:'00000000000'}},
 esim:{path:'/api/esim/buy',body:{plan_id:123}},
 giftcards:{path:'/api/giftcard/buy',body:{plan_id:123,amount:25}},
 datacard:{path:'/api/data_card',body:{network:1,plan_type:'123',card_name:'Sandbox data card',quantity:1}},
 recharge:{path:'/api/recharge_card',body:{network:1,plan_type:'123',card_name:'Sandbox recharge card',quantity:1}},
 exam:{path:'/api/exam',body:{exam:1,quantity:1}},
 bulksms:{path:'/api/bulksms',body:{sender:'Sandbox',number:'2340000000000',message:'Sandbox test only'}},
 flights:{path:'/api/flight/book',body:{flight_id:'OF_SANDBOX',passengers:[{passenger_type:'adult',title:'mr',first_name:'Sandbox',last_name:'Test',dob:'1990-05-10',gender:'male',email:'sandbox@example.invalid',phone_number:'2340000000000'}],email_delivery:'account'}},
 airtimecash:{path:'/api/cash',body:{step:1,network:1,phone:'2340000000000'}}
} as const;
async function operator(req:Request){
 const token=req.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!token||!process.env.NOMBA_TEST_OPERATOR_USER_ID)return false;
 const {data:{user},error}=await admin().auth.getUser(token);
 return !error&&!!user?.email_confirmed_at&&user.id===process.env.NOMBA_TEST_OPERATOR_USER_ID;
}
function sandboxKey(){
 const key=process.env.BILAL_SANDBOX_API_KEY?.trim();
 // Never fall back to the production credential or allow a real key.
 return key?.startsWith('sk_test_')&&key.length>12?key:undefined;
}
export async function GET(req:Request){
 try{if(!await operator(req))return response({error:'Unauthorized'},403);
 return response({configured:!!sandboxKey(),services:Object.keys(fixtures),livePurchases:false});
 }catch{return response({error:'Unavailable'},503)}
}
export async function POST(req:Request){
 try{
  if(!await operator(req))return response({error:'Unauthorized'},403);
  const key=sandboxKey();
  if(!key)return response({error:'Add BILAL_SANDBOX_API_KEY with a sandbox key beginning sk_test_'},503);
  const x=await req.json();
  if(x?.sandbox!==true||typeof x.service!=='string'||!Object.hasOwn(fixtures,x.service))return response({error:'Invalid sandbox test'},400);
  const service=x.service as keyof typeof fixtures;
  const fixture=fixtures[service];
  async function test(expected:'success'|'fail'){
   const ref='SBX_'+randomUUID().replaceAll('-','');
   const body={...fixture.body,...(service==='flights'?{my_trans_id:ref}:{'request-id':ref}),sandbox_status:expected};
   try{
    const r=await fetch('https://bilalsadasub.com'+fixture.path,{method:'POST',headers:{Authorization:'Token '+key,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
    const result=await r.json();
    const reported=typeof result.status==='string'?result.status.toLowerCase():'unknown';
    const valid=expected==='success'?r.ok&&reported==='success':r.status!==401&&r.status!==403&&['fail','failed'].includes(reported);
    // Never return provider keys, verification tokens, PINs, eSIM codes or raw responses.
    return {expected,http:r.status,reported:['success','pending','fail','failed','error'].includes(reported)?reported:'unknown',matched:valid};
   }catch{return {expected,http:0,reported:'unavailable',matched:false}}
  }
  const results=await Promise.all([test('success'),test('fail')]);
  return response({service,sandbox:true,fixtureOnly:true,passed:results.every(r=>r.matched),results,scope:service==='airtimecash'?'OTP initiation only':'Purchase response simulation'});
 }catch{return response({error:'Unavailable'},503)}
}
